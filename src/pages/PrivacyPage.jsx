import { Link } from 'react-router-dom'

// The Privacy Notice shown to pilot participants. The contact address comes from the
// environment so that it can be set per deployment.
export function PrivacyPage() {
  const contact = import.meta.env.VITE_CONTACT_EMAIL

  return (
    <main className="page">
      <article className="card wide">
        <p className="brand">CreatorKit</p>
        <h1>Privacy Notice</h1>
        <p className="muted">
          This notice explains what personal data CreatorKit holds about you during the pilot, how
          it is processed, and how you may obtain or delete it.
        </p>

        <section aria-labelledby="privacy-stored">
          <h2 id="privacy-stored">What is stored</h2>
          <ul>
            <li>
              <strong>Your account.</strong> Your email address, the credentials required to sign in,
              and the profile details you provide: your niche, your goal and your platforms.
            </li>
            <li>
              <strong>Content you create.</strong> The plans, ideas, scripts and captions generated
              for you, your calendar entries, your brand voice settings and the results you record.
            </li>
            <li>
              <strong>Files you upload.</strong> Videos and other files that you upload so that they
              may be repurposed.
            </li>
          </ul>
        </section>

        <section aria-labelledby="privacy-ai">
          <h2 id="privacy-ai">Processing by an AI service</h2>
          <p>
            Text and videos that you submit are sent to an artificial intelligence service, Google
            Gemini, in order to produce the content you request. Please do not submit material that
            you are not entitled to share, or that contains personal data about other people.
          </p>
        </section>

        <section aria-labelledby="privacy-voice">
          <h2 id="privacy-voice">Voice input</h2>
          <p>Voice input is optional, and it has two modes.</p>
          <ul>
            <li>
              <strong>Quick (browser).</strong> Depending on your browser, the audio may be sent to
              the browser provider&rsquo;s speech recognition service for transcription; in Chrome,
              that service is provided by Google. CreatorKit does not receive or store this audio.
              It receives only the text that you choose to submit.
            </li>
            <li>
              <strong>Recorded (Roman letters, Hindi, Telugu).</strong> Your recording is sent through CreatorKit to the Google
              Gemini service for transcription, and it is deleted afterwards.
            </li>
          </ul>
        </section>

        <section aria-labelledby="privacy-delete">
          <h2 id="privacy-delete">Obtaining and deleting your data</h2>
          <p>
            You may download a copy of your data, or permanently delete it, at any time from{' '}
            <Link to="/settings/account">Account settings</Link>. Deletion removes your account and
            the data associated with it, and it cannot be reversed.
          </p>
        </section>

        <section aria-labelledby="privacy-contact">
          <h2 id="privacy-contact">Contact</h2>
          {contact ? (
            <p>
              For any question about this notice or about your data, please write to{' '}
              <a href={`mailto:${contact}`}>{contact}</a>.
            </p>
          ) : (
            <p>
              For any question about this notice or about your data, please contact the person who
              issued your invitation.
            </p>
          )}
        </section>

        <p className="muted">
          <Link to="/">Return to the home page</Link>
        </p>
      </article>
    </main>
  )
}
