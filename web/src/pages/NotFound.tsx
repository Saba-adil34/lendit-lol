import { Link } from 'react-router-dom'
import { CompassIcon } from '@phosphor-icons/react'
import { Empty } from '../components/ui'

export default function NotFound() {
  return (
    <main className="page">
      <div className="wrap">
        <Empty icon={<CompassIcon size={42} weight="fill" />} title="Page not found">
          <p className="muted">This link may be old or mistyped.</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Link className="btn" to="/browse">Browse items</Link>
            <Link className="btn ghost" to="/">Go home</Link>
          </div>
        </Empty>
      </div>
    </main>
  )
}
