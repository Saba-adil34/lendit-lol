import { Component, type ErrorInfo, type ReactNode } from 'react'

/** Last line of defence: a crash in one page shows a friendly screen instead of a blank site. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('[LendIt] page crashed', error, info.componentStack) }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }
  render() {
    if (!this.state.error) return this.props.children
    // a stale deploy chunk is the usual cause: a reload fixes it
    const chunk = /dynamically imported module|Loading chunk|Importing a module script failed/i.test(this.state.error.message)
    return (
      <main className="page">
        <div className="wrap empty" role="alert">
          <div className="ico bad" aria-hidden>!</div>
          <h2 style={{ fontSize: 34 }}>{chunk ? 'LendIt was just updated' : 'Something went wrong'}</h2>
          <p className="muted">{chunk ? 'Reload to get the latest version.' : 'This page hit an error. Reloading usually fixes it.'}</p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn" onClick={() => window.location.reload()}>Reload</button>
            <a className="btn ghost" href="/">Go home</a>
          </div>
        </div>
      </main>
    )
  }
}
