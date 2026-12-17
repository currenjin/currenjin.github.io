# frozen_string_literal: true
require 'cgi'
require 'uri'

module ReadingLinks
  # Keep rendered prose byte-for-byte except for anchor attributes. Skip raw
  # text and comments; quoted attributes may themselves contain angle brackets.
  TAG = %r{<!--.*?-->|<(script|style|textarea|title)\b.*?</\1\s*>|<[a-z](?:[^"'<>]|"[^"]*"|'[^']*')*>}im
  ATTRIBUTE = /\s+([^\s=\/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/

  def reading_links(input, path, origin)
    return input unless input.match?(/<a\s/i)

    base = URI.parse(URI::DEFAULT_PARSER.escape(origin.to_s + path.to_s, /[^\x21-\x7e]/))
    input.gsub(TAG) do |tag|
      next tag unless tag.match?(/\A<a\s/i)

      attrs = {}
      tag.scan(ATTRIBUTE) do |name, double, single, bare|
        attrs[name.downcase] = [double || single || bare, Regexp.last_match.offset(0)]
      end
      next tag if attrs.key?('download') || attrs.key?('onclick')
      next tag if attrs.key?('target') && attrs['target'].first.to_s.downcase != '_blank'
      next tag unless reading_destination?(attrs.dig('href', 0), base)

      rel, range = attrs['rel']
      tokens = CGI.unescapeHTML(rel.to_s).split.reject { |token| token.casecmp?('opener') }
      tokens |= %w[noopener noreferrer]
      result = tag.dup
      result[range.first...range.last] = '' if range
      result.insert(-2, ' target="_blank"') unless attrs.key?('target')
      result.insert(-2, %( rel="#{CGI.escapeHTML(tokens.join(' '))}"))
    end
  end

  private

  def reading_destination?(value, base)
    href = CGI.unescapeHTML(value.to_s).strip
    return false if href.empty? || href.start_with?('#')

    url = base.merge(URI::DEFAULT_PARSER.escape(href, /[^\x21-\x7e]/))
    url.is_a?(URI::HTTP) && !(url.fragment && url.merge('#') == base.merge('#'))
  rescue URI::Error
    false
  end

  Liquid::Template.register_filter(self) if defined?(Liquid::Template)
end
