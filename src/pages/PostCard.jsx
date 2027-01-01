import { platformLabel } from './platforms.js'

export function PostCard({ post, label = `Day ${post.day}` }) {
  return (
    <article className="post-card">
      <p className="post-meta">
        <span className="day">{label}</span>
        <span className="platform">{platformLabel(post.platform)}</span>
      </p>
      <h2>{post.idea}</h2>
      <p className="hook">“{post.hook}”</p>
      {post.pillar && <p className="muted">Topic: {post.pillar}</p>}
      {post.repeat_of && (
        <p className="voice-warning">Close to an earlier post: “{post.repeat_of}”</p>
      )}
      {post.voice_warnings?.length > 0 && (
        <p className="voice-warning">Uses avoided words: {post.voice_warnings.join(', ')}</p>
      )}

      <details>
        <summary>Script, caption and hashtags</summary>
        <dl className="post-details">
          <dt>Script</dt>
          <dd className="script">{post.script}</dd>
          <dt>Call to action</dt>
          <dd>{post.call_to_action}</dd>
          <dt>Caption</dt>
          <dd>{post.caption}</dd>
          {post.thumbnail_ideas?.length > 0 && (
            <>
              <dt>Thumbnail text</dt>
              <dd>
                <ul className="thumbnail-ideas">
                  {post.thumbnail_ideas.map((idea) => (
                    <li key={idea}>{idea}</li>
                  ))}
                </ul>
              </dd>
            </>
          )}
          <dt>Hashtags</dt>
          <dd>
            <ul className="hashtags">
              {post.hashtags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
          </dd>
        </dl>
      </details>

      {post.sourceQuote && (
        <figure className="source-quote">
          <figcaption>Source quote</figcaption>
          <blockquote>“{post.sourceQuote}”</blockquote>
        </figure>
      )}
    </article>
  )
}
