import { useEffect, useRef } from 'react'
import { changelog } from './changelog'
import { Modal } from './Community'

export function WhatsNew({ close }: { close: () => void }) {
  const list = useRef<HTMLDivElement>(null)
  // Runs after the window opens, so arrow keys scroll the list straight away.
  useEffect(() => list.current?.focus(), [])
  return (
    <Modal title="What’s new" className="updates" close={close}>
      <div
        ref={list}
        className="update-list"
        role="region"
        aria-label="Updates"
        tabIndex={0}
      >
        {changelog.map((update) => (
          <section key={update.id}>
            <h3>{update.date}</h3>
            <ul>
              {update.changes.map((change) => (
                <li key={change.title}>
                  <strong>{change.title}</strong>
                  <p>{change.text}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <button className="primary" onClick={close}>
        Let’s fly
      </button>
    </Modal>
  )
}
