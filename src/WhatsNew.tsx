import { useEffect, useRef, useState } from 'react'
import { changelog } from './changelog'
import { Modal } from './Community'

export function WhatsNew({ close }: { close: () => void }) {
  const list = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  function check() {
    const el = list.current
    if (el) setMore(el.scrollHeight - el.clientHeight - el.scrollTop > 8)
  }
  useEffect(() => {
    // Runs after the window opens, so arrow keys scroll the list straight away.
    list.current?.focus()
    const watch = new ResizeObserver(check)
    watch.observe(list.current!)
    return () => watch.disconnect()
  }, [])
  return (
    <Modal title="What’s new" className="updates" close={close}>
      <div
        ref={list}
        onScroll={check}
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
      {more && (
        <div className="update-more" aria-hidden="true">
          <span>Scroll for more ▼</span>
        </div>
      )}
      <button className="primary" onClick={close}>
        Let’s fly
      </button>
    </Modal>
  )
}
