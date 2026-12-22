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

  def test_cards_keep_their_filter_kind_and_visible_media_kind
    { 'book' => 'book', 'music' => 'music', 'webtoon' => 'webtoon',
      'movie' => 'video', 'tv' => 'video', 'animation' => 'video',
      'game' => 'other', 'exhibition' => 'other', 'other' => 'other',
      nil => 'other', '' => 'other', 'podcast' => 'podcast', 'video' => 'video' }.each do |type, expected|
      html = card('type' => type)
      assert_includes html, %(data-kind="#{expected}"), type.inspect
      visible = type.to_s.empty? ? 'other' : type
      assert_includes html, %(<p class="review-archive-kind">#{visible} record</p>), type.inspect
    end
  end

  def test_unknown_or_missing_status_is_other
    { 'finished' => 'finished', 'reading' => 'reading', 'want' => 'want',
      'other' => 'other', 'paused' => 'other', '' => 'other', nil => 'other' }.each do |status, expected|
      assert_includes card('status' => status), %(data-status="#{expected}"), status.inspect
    end
  end

  def test_every_known_media_type_belongs_to_exactly_one_group
    members = DATA['review_filters']['groups'].flat_map { |group| group['members'] }
    assert_equal DATA['review_types'].keys.sort, members.sort
  end
end
