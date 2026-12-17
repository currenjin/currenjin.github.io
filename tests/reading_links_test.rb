# frozen_string_literal: true
require 'minitest/autorun'
require_relative '../_plugins/reading_links'

class ReadingLinksTest < Minitest::Test
  include ReadingLinks

  def render(html)
    reading_links(html, '/posts/a/', 'https://example.org')
  end

  def test_destinations_and_existing_rel
    %w[/wiki/b/#topic ../b/ https://elsewhere.org //elsewhere.org/file].each do |url|
      html = %(<a href="#{url}" rel="nofollow">B</a>)
      result = render(html)
      assert_includes result, 'target="_blank"'
      assert_includes result, 'rel="nofollow noopener noreferrer"'
      assert_equal result, render(result)
    end
  end

  def test_local_and_explicit_behavior
    %w[#fn:1 #heading /posts/a/#here ./#here https://example.org/posts/a/#here mailto:a@example.org tel:123].each do |url|
      html = %(<a href="#{url}">A</a>)
      assert_equal html, render(html)
    end
    html = %q(<a href="/b" download>B</a><a href="/b" target="_self">B</a><a onclick="go()" href="/b">B</a>)
    assert_equal html, render(html)
  end

  def test_quoted_markup_and_examples_are_untouched
    html = %q(<!-- <a href="/b"> --><script>const x = '<a href="/b">'</script><code>&lt;a href="/b"&gt;</code>)
    assert_equal html, render(html)
    assert_includes render(%q(<a title="a > b" href='/b'>B</a>)), 'target="_blank"'
  end
end
