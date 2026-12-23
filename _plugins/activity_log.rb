# frozen_string_literal: true
require 'date'
require 'uri'

# The only public activity view. Raw data can contain drafts; templates must use
# site.activity_log, never site.data.activity_log. Requires a non-safe build.
module ActivityLog
  def self.prepare(site)
    rows = site.data['activity_log']
    rows = [] unless rows.is_a?(Array)
    site.config['activity_log'] = rows.map do |row|
      next unless row.is_a?(Hash) && row['public'].equal?(true)
      next if row['draft'].equal?(true) || row['published'].equal?(false)
      next unless row['id'].is_a?(String) && row['id'].match?(/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/)
      next unless row['title'].is_a?(String) && !row['title'].strip.empty?
      day = row['date'].to_s
      next unless day.match?(/\A[0-9]{4}(?:-[0-9]{2}(?:-[0-9]{2})?)?\z/)
      parts = day.split('-').map(&:to_i)
      next unless parts.first.positive?
      begin
        # Validate partial calendar dates without publishing invented month/day values.
        Date.new(parts[0], parts[1] || 1, parts[2] || 1)
      rescue ArgumentError
        next
      end

      precision = { 4=>'year', 7=>'month', 10=>'day' }.fetch(day.length)
      item = { 'id'=>row['id'], 'date'=>day, 'date_precision'=>precision,
               'date_label'=>(precision == 'year' ? day : day[2..-1]), 'title'=>row['title'],
               'url'=>"/log/##{row['id']}" }
      if row['category'] == 'career'
        item['category'] = 'career'
        finish = row['end_date']
        if finish.nil? && row['ongoing'].equal?(true)
          item['ongoing'] = true
        elsif !row['ongoing'].equal?(true) && finish.is_a?(String) &&
              finish.length == day.length && finish >= day &&
              finish.match?(/\A[0-9]{4}(?:-[0-9]{2}(?:-[0-9]{2})?)?\z/)
          year, month, date = finish.split('-').map(&:to_i)
          item['end_date'] = finish if Date.valid_date?(year, month || 1, date || 1)
        end
      end
      if row['summary'].is_a?(String) && !row['summary'].strip.empty?
        item['summary'] = row['summary']
      end
      if row['result'].is_a?(String) && !row['result'].strip.empty?
        item['result'] = row['result']
      end
      begin
        url = URI.parse(row['project_url'].to_s)
        if url.is_a?(URI::HTTPS) && url.host && !url.host.empty? && !url.userinfo
          item['project_url'] = url.to_s
        end
      rescue URI::InvalidURIError
        # Keep the entry, but never render an unsafe optional project link.
      end
      item
    end.compact.sort_by { |item| item['date'] }.reverse
  end

  class Generator < Jekyll::Generator
    safe false
    priority :highest
    def generate(site)
      ActivityLog.prepare(site)
    end
  end
end
