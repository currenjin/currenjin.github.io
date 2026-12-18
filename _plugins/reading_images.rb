# frozen_string_literal: true
require_relative 'reading_links'

module ReadingImages
  def reading_images(input)
    first_image = true
    input.gsub(ReadingLinks::TAG) do |tag|
      next tag unless tag.match?(/\A<img(?=\s|\/?>)/i)

      first = first_image
      first_image = false
      attrs = tag.scan(ReadingLinks::ATTRIBUTE).to_h do |name, double, single, bare|
        [name.downcase, double || single || bare]
      end
      next tag if first || attrs.key?('loading') || attrs['fetchpriority'].to_s.casecmp?('high')

      tag.sub(/\A<img/i) { |name| %(#{name} loading="lazy") }
    end
  end

  Liquid::Template.register_filter(self) if defined?(Liquid::Template)
end