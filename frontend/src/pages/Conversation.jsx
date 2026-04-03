import { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

export default function Conversation() {
  const { convId } = useParams()
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const bottomRef = useRef(null)
  const prevCountRef = useRef(0)

  const fetchMessages = () => {
    if (!user) return
    fetch(`/api/messages/conversations/${convId}`, {
      headers: { Authorization: `Bearer ${user.access_token}` },
    })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(d => setData(d))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchMessages()
    const interval = setInterval(fetchMessages, 3000)
    return () => clearInterval(interval)
  }, [convId])

  useEffect(() => {
    const count = data?.messages?.length ?? 0
    if (count !== prevCountRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
      prevCountRef.current = count
    }
  }, [data?.messages?.length])

  const handleSend = async (e) => {
    e.preventDefault()
    if (!body.trim() || sending) return
    setSending(true)
    try {
      const res = await fetch(`/api/messages/conversations/${convId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.access_token}`,
        },
        body: JSON.stringify({ body: body.trim() }),
      })
      if (res.ok) {
        setBody('')
        fetchMessages()
      }
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="flex flex-col" style={{ height: 'calc(100vh - 56px)' }}>
      {/* Header */}
      <div className="bg-green-900 px-6 py-5 flex-shrink-0">
        <div className="max-w-3xl mx-auto">
          <Link
            to="/messages"
            className="text-green-400 text-xs font-bold uppercase tracking-widest hover:underline block mb-2"
          >
            ← Inbox
          </Link>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-green-600 rounded-full flex items-center justify-center text-white font-black text-lg">
              {(data?.other_user_name || '?')[0]}
            </div>
            <div>
              <p className="font-black text-white">{data?.other_user_name}</p>
              {data?.gig_title && (
                <p className="text-xs text-green-300">Re: {data.gig_title}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-6 bg-gray-50 dark:bg-gray-950">
        <div className="max-w-3xl mx-auto space-y-3">
          {data?.messages?.length === 0 && (
            <p className="text-center text-gray-400 text-sm py-10">
              No messages yet. Say hello!
            </p>
          )}
          {data?.messages?.map(msg => {
            const isMe = msg.sender_id === user.user_id
            return (
              <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[70%] px-4 py-2.5 rounded-2xl text-sm ${
                    isMe
                      ? 'bg-green-600 text-white rounded-br-sm'
                      : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 rounded-bl-sm'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                  <p className={`text-[10px] mt-1 ${isMe ? 'text-green-200' : 'text-gray-400'}`}>
                    {timeAgo(msg.created_at)}
                  </p>
                </div>
              </div>
            )
          })}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Input */}
      <div className="flex-shrink-0 border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-6 py-4">
        <form onSubmit={handleSend} className="max-w-3xl mx-auto flex gap-3">
          <input
            value={body}
            onChange={e => setBody(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500"
          />
          <button
            type="submit"
            disabled={!body.trim() || sending}
            className="btn bg-green-600 hover:bg-green-700 text-white px-5 py-2.5 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Send
          </button>
        </form>
      </div>
    </div>
  )
}
