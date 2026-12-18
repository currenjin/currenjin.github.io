# frozen_string_literal: true
require 'kramdown'
require 'cgi'
require 'strscan'
require_relative 'reading_links'
module ArticleToc
  COVER_PARAGRAPH = %r{<p>\s*<img\b(?:[^"'<>]|"[^"]*"|'[^']*')*>\s*</p>}i
  LEGACY_TOC_MARKER = %r{<ul>\s*<li>TOC</li>\s*</ul>}

  def self.text(element)
    return element.value.code_point.chr(Encoding::UTF_8) if element.type == :entity
    return element.value.to_s if %i[text codespan].include?(element.type)
    element.children.map { |child| text(child) }.join
  end

  # Consume one rendered list without interpreting quoted attributes as tags.
  # Keep its original inner bytes, including inline markup and deeper lists.
  def self.list_contents(scanner)
    start = scanner.pos
    depth = 1
    until scanner.eos?
      next if scanner.skip(/[^<]+/)
      tag = scanner.scan(ReadingLinks::TAG) || scanner.scan(%r{</[a-z0-9]+>}i)
      return unless tag
      depth += 1 if tag.match?(/\A<ul\b/i)
      depth -= 1 if tag == '</ul>'
      return scanner.string.byteslice(start...scanner.pos - tag.bytesize) if depth.zero?
    end
    nil
  end

  module Filters
    def wiki_article(input, title, enabled = true)
      html = article_toc(input, enabled)
      original = { 'html' => html }
      scanner = StringScanner.new(html)
      scanner.skip(/\s*/)
      opening = scanner.scan(/<ul id="markdown-toc">/)
      if opening
        return original unless scanner.scan(%r{\s*<li><a href="#([^"<>]+)" id="markdown-toc-\1">([^<]+)</a>\s*})
        root_id, label = scanner[1], scanner[2]
        children = scanner.skip(/<ul>/) ? ArticleToc.list_contents(scanner) : ''
        return original unless children && scanner.skip(%r{\s*</li>})
        siblings = ArticleToc.list_contents(scanner)
        return original unless siblings
        scanner.skip(/\s*/)
      end

      prefix = scanner.scan(COVER_PARAGRAPH)
      prefix ||= scanner.scan(LEGACY_TOC_MARKER) if opening
      prefix = prefix.to_s + (prefix ? scanner.scan(/\s*/).to_s : '')

      # Only an unadorned first heading is interchangeable with the page title.
      return original unless scanner.scan(%r{<h1 id="([^"<>]+)">([^<]+)</h1>})
      id, text = scanner[1], scanner[2]
      return original unless CGI.unescapeHTML(text).strip == CGI.unescapeHTML(title.to_s).strip
      return original if opening && (root_id != id || label != text)

      body = prefix + scanner.rest
      result = { 'title_id' => CGI.unescapeHTML(id), 'html' => body }
      if opening
        result['toc_id'] = "markdown-toc-#{result['title_id']}"
        items = children + siblings
        if items.strip.empty?
          result['empty_toc'] = true
        else
          result['html'] = opening + items + "</ul>\n" + body
        end
      end
      result
    end

    # Parse rendered HTML with Jekyll's existing parser, but NEVER serialize the
    # body again. Read original IDs and prefix only navigation; no new gems.
    def article_toc(input, enabled = true)
      return input if enabled.equal?(false)
      # Kramdown's rendered TOC starts with this unambiguous list tag. Anchor
      # at the body start so escaped code and quoted attribute examples cannot
      # bypass generation. Less canonical markup keeps the parser fallback.
      return input if input.match?(/\A\s*<ul\s+id=(["'])markdown-toc\1\s*>/)
      tree = Kramdown::Document.new(input, input: 'html').root
      headings = []
      existing = false
      visit = lambda do |element|
        existing = true if element.attr['id'] == 'markdown-toc'
        headings << element if element.type == :header && element.attr['id']
        element.children.each { |child| visit.call(child) }
      end
      visit.call(tree)
      return input if existing || headings.empty?
      root = { level: 0, items: [] }
      stack = [root]
      headings.each do |heading|
        level = heading.options.fetch(:level)
        stack.pop while stack.length > 1 && level < stack.last[:level]
        if level > stack.last[:level] && !stack.last[:items].empty?
          nested = stack.last[:items].last[:nested] || { level: level, items: [] }
          nested[:level] = level
          stack.last[:items].last[:nested] = nested
          stack << nested
        else
          stack.last[:level] = level
        end
        stack.last[:items] << { id: heading.attr['id'], title: ArticleToc.text(heading) }
      end
      render = lambda do |list, top|
        "<ul#{top ? ' id="markdown-toc"' : ''}>" + list[:items].map do |item|
          id = CGI.escapeHTML(item[:id])
          '<li><a href="#' + id + '" id="markdown-toc-' + id + '">' + CGI.escapeHTML(item[:title]) + '</a>' +
            (item[:nested] ? render.call(item[:nested], false) : '') + '</li>'
        end.join + '</ul>'
      end
      render.call(root, true) + "\n" + input
    end
  end
  Liquid::Template.register_filter(Filters) if defined?(Liquid::Template)
end
