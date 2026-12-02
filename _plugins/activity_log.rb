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
      if row['summary'].is_a?(String) && !row['summary'].strip.empty?
        item['summary'] = row['summary']
      end
      if row['result'].is_a?(String) && !row['result'].strip.empty?
        item['result'] = row['result']
      end
      project_url = https_url(row['project_url'])
      item['project_url'] = project_url if project_url
      event_url = https_url(row['event_url'])
      project_name = row['project_name']
      if event_url && project_url && project_name.is_a?(String) && !project_name.strip.empty?
        event_name = item['title'].delete_suffix(" - #{project_name}")
        if event_name != item['title'] && !event_name.strip.empty?
          item.merge!('event_url'=>event_url, 'event_name'=>event_name, 'project_name'=>project_name)
        end
      end
      item
    end.compact.sort_by { |item| item['date'] }.reverse
  end

  def self.https_url(value)
    return unless value.is_a?(String)

    url = URI.parse(value)
    url.to_s if url.is_a?(URI::HTTPS) && url.host && !url.host.empty? && !url.userinfo
  rescue URI::InvalidURIError
    nil
  end

  class Generator < Jekyll::Generator
    safe false
    priority :highest
    def generate(site)
      ActivityLog.prepare(site)
    end
  end
end
