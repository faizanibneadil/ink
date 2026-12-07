import Link from 'next/link'

import { NoteIcon, SettingsIcon } from '@/components/Frontend/icons'
import { Workspace } from '@/components/Frontend/Workspace'

const Sidebar = () => (
  <nav aria-label="Sidebar" className="sidebar__inner">
    <div className="sidebar__brand">
      <span aria-hidden="true" className="sidebar__logo">
        I
      </span>
      <span className="sidebar__name">Ink</span>
    </div>

    <p className="sidebar__label">Notes</p>
    <ul className="sidebar__list">
      <li>
        <span aria-current="page" className="sidebar__item sidebar__item--active">
          <NoteIcon />
          Note
        </span>
      </li>
    </ul>

    <div className="sidebar__footer">
      <Link className="sidebar__item" href="/payload">
        <SettingsIcon />
        Admin panel
      </Link>
    </div>
  </nav>
)

export default function HomePage() {
  return (
    <Workspace sidebar={<Sidebar />} title="Note">
      <article aria-label="Note" className="note">
        <h1 className="note__title">Note</h1>
      </article>
    </Workspace>
  )
}
