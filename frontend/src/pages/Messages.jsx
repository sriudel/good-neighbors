import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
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

export default function Messages() {
  const { user } = useAuth()
  const [conversations, setConversations] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    fetch('/api/messages/conversations', {
      headers: { Authorization: `Bearer ${user.access_token}` },
    })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(d => setConversations(d.conversations || []))
      .finally(() => setLoading(false))
  }, [user])

  const backLink = user?.role === 'business' ? '/business' : '/artist'

  return (
    <div>
      <div className="bg-green-900 px-6 py-10">
        <div className="max-w-3xl mx-auto animate-fade-up">
          <Link
            to={backLink}
            className="text-green-400 text-xs font-bold uppercase tracking-widest hover:underline block mb-3"
          >
            ← Back
          </Link>
          <h1 className="text-3xl font-black text-white">Messages</h1>
          <p className="text-green-200 mt-1 text-sm">
            {loading
              ? 'Loading...'
              : `${conversations.length} conversation${conversations.length !== 1 ? 's' : ''}`}
          </p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-8">
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : conversations.length === 0 ? (
          <div className="text-center py-20 text-gray-400 text-sm">No messages yet.</div>
        ) : (
          <div className="space-y-3">
            {conversations.map(conv => (
              <Link
                key={conv.id}
                to={`/messages/${conv.id}`}
                className="card p-4 flex items-center gap-4 hover:shadow-lg transition-shadow"
              >
                <div className="w-11 h-11 bg-green-600 rounded-full flex items-center justify-center text-white font-black text-lg flex-shrink-0">
                  {(conv.other_user_name || '?')[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-gray-900 dark:text-gray-100 truncate">
                      {conv.other_user_name}
                    </p>
                    <span className="text-xs text-gray-400 flex-shrink-0">
                      {timeAgo(conv.last_message_at)}
                    </span>
                  </div>
                  {conv.gig_title && (
                    <p className="text-xs text-green-600 dark:text-green-400 font-semibold truncate">
                      Re: {conv.gig_title}
                    </p>
                  )}
                  {conv.last_message && (
                    <p className="text-sm text-gray-500 dark:text-gray-400 truncate mt-0.5">
                      {conv.last_message}
                    </p>
                  )}
                </div>
                {conv.unread_count > 0 && (
                  <span className="bg-green-600 text-white text-xs font-black px-2 py-1 rounded-full flex-shrink-0">
                    {conv.unread_count}
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
