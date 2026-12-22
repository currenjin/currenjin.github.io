# frozen_string_literal: true
require 'minitest/autorun'
require 'bundler/setup'
require 'jekyll'
require 'yaml'
require_relative '../_plugins/readable_excerpt'

# Renders the real templates with the real definitions, so expected values below
# are the published behavior rather than a copy of the implementation.
class ReviewFiltersTest < Minitest::Test
  ROOT = File.expand_path('..', __dir__)
  DATA = %w[review_filters review_types].to_h do |name|
    [name, YAML.safe_load(File.read(File.join(ROOT, "_data/#{name}.yml"), encoding: 'UTF-8'))]
  end
  LAYOUT = File.read(File.join(ROOT, '_layouts/reviews.html'), encoding: 'UTF-8')
  CARD = File.read(File.join(ROOT, '_includes/review-card.html'), encoding: 'UTF-8')
  DETAIL = File.read(File.join(ROOT, '_layouts/review.html'), encoding: 'UTF-8').sub(/\A---\n.*?^---\n/m, '')

  def site(data = DATA)
    { 'data' => data, 'reviews' => [], 'baseurl' => '' }
  end

  def buttons(group, data = DATA)
    controls = LAYOUT[/<section class="review-type-controls".*?<\/section>/m]
    html = Liquid::Template.parse(controls).render!('site' => site(data))
    html[/data-review-filter-group="#{group}">(.*?)<\/div>/m, 1]
  end

  def card(attributes)
    review = { 'title' => '작품', 'url' => '/reviews/1/', 'content' => '' }.merge(attributes)
    Liquid::Template.parse(CARD).render!('site' => site, 'include' => { 'review' => review })
  end

  def detail(attributes)
    page = { 'title' => '작품', 'url' => '/reviews/1/' }.merge(attributes)
    Liquid::Template.parse(DETAIL).render!('site' => site, 'page' => page, 'content' => '')
  end

  def card_label(html)
    html[/<p class="review-archive-kind">(.*?)<\/p>/, 1]
  end

  def detail_label(html)
    html[/<p class="eyebrow">(.*?)<\/p>/, 1]
  end

  def test_kind_buttons_keep_their_exact_markup_and_order
    expected = <<-HTML
      <button class="filter" data-review-filter="all" aria-pressed="true">전체</button>
      <button class="filter" data-review-filter="book" aria-pressed="false">책</button>
      <button class="filter" data-review-filter="music" aria-pressed="false">음악</button>
      <button class="filter" data-review-filter="video" aria-pressed="false">영상</button>
      <button class="filter" data-review-filter="webtoon" aria-pressed="false">웹툰</button>
      <button class="filter" data-review-filter="other" aria-pressed="false">기타</button>
    HTML
    assert_equal "\n#{expected}    ", buttons('kind')
  end

  def test_status_buttons_keep_their_order_and_labels
    pairs = buttons('status').scan(/data-review-filter="([^"]+)" aria-pressed="([^"]+)">([^<]+)</)
    assert_equal [%w[all true 전체], %w[finished false 완료], %w[reading false 진행중], %w[want false 예정]], pairs
  end

  def test_buttons_follow_the_definitions
    data = { 'review_filters' => { 'groups' => [{ 'id' => 'sample', 'label' => '표본' }], 'statuses' => [] } }
    assert_equal %w[all sample], buttons('kind', data).scan(/data-review-filter="([^"]+)"/).flatten
    assert_equal %w[all], buttons('status', data).scan(/data-review-filter="([^"]+)"/).flatten
  end

  def test_media_labels_are_localized_without_changing_filter_keys
    { 'book' => %w[book 책], 'music' => %w[music 음악], 'webtoon' => %w[webtoon 웹툰],
      'movie' => %w[video 영화], 'tv' => %w[video TV], 'animation' => %w[video 애니메이션],
      'game' => %w[other 게임], 'exhibition' => %w[other 전시], 'other' => %w[other 기타],
      nil => %w[other 기타], '' => %w[other 기타],
      'podcast' => %w[podcast 기타], 'video' => %w[video 기타] }.each do |type, (key, label)|
      html = card('type' => type)
      assert_includes html, %(data-kind="#{key}"), type.inspect
      assert_equal "#{label} 기록", card_label(html), type.inspect
      assert_equal "#{label} / 기록", detail_label(detail('type' => type)), type.inspect
    end
  end

  def test_status_labels_are_localized_without_changing_filter_keys
    { 'finished' => %w[finished 완료], 'reading' => %w[reading 진행중], 'want' => %w[want 예정],
      'other' => %w[other 기록], 'paused' => %w[other 기록],
      '' => %w[other 기록], nil => %w[other 기록] }.each do |status, (key, label)|
      review = { 'type' => 'music', 'status' => status }
      html = card(review)
      assert_includes html, %(data-status="#{key}"), status.inspect
      assert_equal "음악 #{label}", card_label(html), status.inspect
      assert_equal "음악 / #{label}", detail_label(detail(review)), status.inspect
    end
  end

  def test_completion_date_replaces_the_status_label_only_on_cards
    { 'finished' => %w[finished 완료], 'paused' => %w[other 기록], nil => %w[other 기록] }.each do |status, (key, label)|
      review = { 'type' => 'music', 'status' => status, 'end_date' => '2024-03-05' }
      html = card(review)
      assert_includes html, %(data-end-date="2024-03-05" data-kind="music" data-status="#{key}"), status.inspect
      assert_equal '음악 2024.03.05', card_label(html), status.inspect

      page = detail(review)
      assert_equal "음악 / #{label}", detail_label(page), status.inspect
      assert_equal '2024.03.05', page[/<p class="byline">(.*?)<\/p>/, 1].strip, status.inspect
    end
  end

  def test_every_known_media_type_belongs_to_exactly_one_group
    members = DATA['review_filters']['groups'].flat_map { |group| group['members'] }
    assert_equal DATA['review_types'].keys.sort, members.sort
  end
end
