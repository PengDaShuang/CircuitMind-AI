import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
export function Modal({
  children,
  title,
  close,
}: {
  children: ReactNode
  title: string
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      className="cm-dialog"
      onCancel={close}
      ref={ref}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="row line-title">
          {title}
          <button aria-label="关闭" className="icon ml-auto" onClick={close}>
            <X />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </dialog>
  )
}
export function download(name: string, data: string, type = 'application/json') {
  const link = document.createElement('a'),
    url = URL.createObjectURL(new Blob([data], { type }))
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export type Config = { configured: boolean; baseUrl: string; model: string }
export async function request(path: string, body?: unknown, method = body ? 'POST' : 'GET') {
  const r = await fetch('/api/' + path, {
    method,
    body: body ? JSON.stringify(body) : undefined,
    headers: { 'Content-Type': 'application/json' },
  })
  const data = await r.json()
  if (!r.ok) throw Error(data.error || '本地服务请求失败')
  return data
}
