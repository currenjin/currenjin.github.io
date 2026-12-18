require 'minitest/autorun'
# CI's bundled dependencies live outside Ruby's global gem path. Load the
# standard-library test runner first, then activate the existing Jekyll bundle.
require 'bundler/setup'
require_relative '../_plugins/article_toc'
require_relative '../_plugins/reading_images'
require 'kramdown-parser-gfm'
class ArticleTocTest < Minitest::Test
  include ArticleToc::Filters
  include ReadingImages

  def test_reading_images_loads_the_first_by_default_and_preserves_author_choices
    body = <<~HTML
      <!-- <img src="comment"> -->
      <script>const example = '<img src="example">';</script>
      <img src="first" alt="A > B">
      <picture><source srcset="wide"><IMG src="second" /></picture>
      <img src="optout" LOADING="eager">
      <img src="priority" fetchpriority="HIGH">
      <img src=bare/>
    HTML
    result = body.sub('<IMG src="second"', '<IMG loading="lazy" src="second"')
                 .sub('<img src=bare/>', '<img loading="lazy" src=bare/>')
    assert_equal result, reading_images(body)
    assert_equal result, reading_images(result)
  end
  def test_wiki_promotes_only_first_title_and_keeps_nested_links_and_later_roots
    title = 'Grafana, Loki, Tempo 정리'
    body = Kramdown::Document.new("* TOC\n{:toc}\n\n# #{title}\n\nIntro [link](x.md)[^1]\n\n## Child\n\n### Nested\n\n# Other\n\n[^1]: Note", input: 'GFM').to_html
    result = wiki_article(body, title)
    id = result.fetch('title_id')
    assert_equal 'grafana-loki-tempo-정리', id
    assert_equal "markdown-toc-#{id}", result['toc_id']
    html = result.fetch('html')
    assert_match(/\A<ul id="markdown-toc">\s*<li><a href="#child"/, html)
    assert_equal %w[child nested other], html.scan(/<a href="#([^"]+)" id="markdown-toc-/).flatten
    assert html.end_with?(body.split('</h1>', 2).last)
    refute_includes html, title
  end

  def test_wiki_no_outline_generated_outline_and_title_only
    title = '<h1 id="one">A &amp; B</h1>'
    rest = '<p>Intro</p><h2 id="two">Two</h2>'
    assert_equal rest, wiki_article(title + rest, 'A & B', false)['html']
    assert_equal 'one', wiki_article(title, 'A & B', false)['title_id']
    assert_equal '', wiki_article(title, 'A & B')['html']
    assert_equal article_toc(rest), wiki_article(title + rest, 'A & B')['html']
  end

  def test_wiki_promotes_title_after_a_cover_or_legacy_toc_marker
    heading = '<h1 id="stable-title">Title</h1>'
    rest = '<h2 id="child">Child</h2>'
    ['', '<p><img src="cover.jpg" alt="A > B" /></p>', "<ul>\n  <li>TOC</li>\n</ul>"].each do |prefix|
      result = wiki_article(prefix + heading + rest, 'Title')
      assert_equal 'stable-title', result['title_id']
      assert_includes result.fetch('html'), prefix
      refute_includes result.fetch('html'), heading
      assert_includes result.fetch('html'), 'href="#child"'
    end
  end

  def test_wiki_preserves_nonleading_distinct_and_semantic_titles
    heading = '<h1 id="one">Title</h1>'
    ["<p>Intro</p>#{heading}", "<blockquote>#{heading}</blockquote>", '<p>No heading</p>',
     heading.sub('Title', 'title'), heading.sub('Title', '<code>Title</code>'),
     heading.sub('Title', '<a href="x.md">Title</a>'), heading.sub('id=', 'lang="en" id='),
     '<ul id="markdown-toc"><li>Custom</li></ul>' + heading].each do |body|
      assert_equal({ 'html' => article_toc(body) }, wiki_article(body, 'Title'))
    end
  end

  def test_generates_from_rendered_headings_without_changing_body
    body = '<h2 id="original">Original &amp; exact</h2><p>Question bytes.</p><h3 id="child">Child</h3><h2 id="next">Next</h2>'
    result = article_toc(body)
    assert result.end_with?(body)
    tree = Kramdown::Document.new(result, input: 'html').root
    links = []
    visit = lambda { |e| links << e if e.type == :a; e.children.each { |c| visit.call(c) } }
    visit.call(tree)
    assert_equal %w[original child next], links.map { |a| a.attr['href'].delete_prefix('#') }
    assert_equal 'markdown-toc-child', links[1].attr['id']
    assert_equal 'Original & exact', ArticleToc.text(links.first)
  end
  def test_skipped_heading_levels_do_not_drop_links
    body = '<h2 id="a">A</h2><h4 id="b">B</h4><h3 id="c">C</h3><h4 id="d">D</h4><h2 id="e">E</h2>'
    result = article_toc(body)
    assert_equal %w[a b c d e], result.scan(/href="#([^"]+)"/).flatten
    assert result.end_with?(body)
  end
  def test_rendered_toc_prefix_skips_parser_and_preserves_same_body
    ['"', "'"].each do |quote|
      body = "\n<ul id=#{quote}markdown-toc#{quote}><li>Authored</li></ul>\n<h2 id=\"keep\">Keep</h2>"
      Kramdown::Document.stub(:new, ->(*) { flunk 'existing rendered TOC must not be reparsed' }) do
        assert_same body, article_toc(body)
      end
    end
  end

  def test_identifier_in_escaped_code_does_not_skip_generation
    body = '<pre><code>&lt;ul id="markdown-toc"&gt;</code></pre><h2 id="keep">Keep</h2>'
    result = article_toc(body)
    assert result.start_with?('<ul id="markdown-toc">')
    assert_includes result, 'href="#keep"'
    assert result.end_with?(body)
  end

  def test_quoted_attribute_text_does_not_skip_generation
    bodies = [
      %q{<p title='<ul id="markdown-toc">'>Quoted example</p>},
      %q{<p title="<ul id='markdown-toc'>">Quoted example</p>},
      %q{<p>"id='markdown-toc'" and "id="markdown-toc""</p>},
      %q{<!-- <ul id="markdown-toc"> --><p>Comment example</p>}
    ]
    bodies.each do |example|
      body = example + '<h2 id="keep">Keep</h2>'
      result = article_toc(body)
      assert result.start_with?('<ul id="markdown-toc">'), example
      assert_includes result, 'href="#keep"'
      assert result.end_with?(body)
    end
  end

  def test_nonprefix_existing_toc_remains_byte_identical
    body = '<p>Intro</p><ul class="toc" id="markdown-toc"><li>Authored</li></ul><h2 id="keep">Keep</h2>'
    assert_same body, article_toc(body)
  end

  def test_existing_wiki_toc_and_explicit_opt_out_are_byte_identical
    body = '<ul id="markdown-toc"><li>Authored</li></ul><h2 id="keep">Keep</h2>'
    assert_equal body, article_toc(body)
    assert_equal '<h2 id="keep">Keep</h2>', article_toc('<h2 id="keep">Keep</h2>', false)
    assert_equal '<p>No headings</p>', article_toc('<p>No headings</p>')
  end
end
