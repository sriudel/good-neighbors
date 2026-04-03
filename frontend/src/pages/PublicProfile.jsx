import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'

function useStartConversation() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const start = async (otherUserId, gigId = null) => {
    if (!user) { navigate('/login'); return }
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/messages/conversations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.access_token}`,
        },
        body: JSON.stringify({ other_user_id: otherUserId, gig_id: gigId }),
      })
      if (res.ok) {
        const { conversation_id } = await res.json()
        navigate(`/messages/${conversation_id}`)
      } else {
        setError('Could not start conversation. Try again.')
      }
    } catch {
      setError('Network error. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return { start, loading, error }
}

export default function PublicProfile() {
  const { role, id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { start: startConversation, loading: msgLoading, error: msgError } = useStartConversation()

  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const canMessage = user && user.user_id !== id

  useEffect(() => {
    fetch(`/api/profiles/${role}/${id}`)
      .then(res => res.ok ? res.json() : Promise.reject(res.status))
      .then(data => setProfile(data))
      .catch(() => setError('Profile not found.'))
      .finally(() => setLoading(false))
  }, [role, id])

  return (
    <div>
      <div className="bg-green-900 px-6 py-10">
        <div className="max-w-3xl mx-auto animate-fade-up">
          <button
            onClick={() => navigate(-1)}
            className="text-green-400 text-xs font-bold uppercase tracking-widest hover:underline mb-3 block"
          >
            ← Back
          </button>
          
          <div className="flex justify-between items-start gap-4 flex-wrap">
            <div>
              <p className="text-green-400 text-xs font-bold uppercase tracking-widest mb-1">
                {role === 'artist' ? 'Artist Profile' : 'Business Profile'}
              </p>
              <h1 className="text-3xl font-black text-white">
                {loading ? '...' : profile?.display_name || profile?.business_name || 'Profile'}
              </h1>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-8">
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : error ? (
          <div className="text-center py-20 text-red-500 text-sm">{error}</div>
        ) : profile && role === 'artist' ? (
          <ArtistView profile={profile} canMessage={canMessage} onMessage={() => startConversation(id)} msgLoading={msgLoading} msgError={msgError} />
        ) : profile && role === 'business' ? (
          <BusinessView profile={profile} canMessage={canMessage} onMessage={() => startConversation(id)} msgLoading={msgLoading} msgError={msgError} />
        ) : null}
        
        {profile && <PortfolioGallery media={profile.portfolio_media} />}
      </div>
    </div>
  )
}

function PortfolioGallery({ media }) {
  const [viewMedia, setViewMedia] = useState(null);
  
  if (!media || media.length === 0) return null;
  return (
    <div className="mt-8">
      <div className="flex items-center justify-center border-t border-gray-200 dark:border-gray-800 pt-4 mb-4">
        <span className="text-sm font-bold uppercase tracking-widest text-gray-900 dark:text-gray-100 flex items-center gap-2">
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M2 2h20v20H2zm2 2v16h16V4zm4 4h8v8H8z"/></svg>
          Portfolio
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1 md:gap-2">
        {media.map((url, i) => {
          const isVideo = url.match(/\.(mp4|webm|ogg|mov)$/i);
          return isVideo ? (
            <div key={i} className="relative group aspect-square bg-gray-100 dark:bg-gray-900 overflow-hidden cursor-pointer" onClick={() => setViewMedia(url)}>
              <video src={url} className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]" muted />
              {/* Top-right video icon */}
              <div className="absolute top-2 right-2 flex items-center justify-center drop-shadow-md">
                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
              </div>
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all pointer-events-none" />
            </div>
          ) : (
            <div key={i} className="relative group aspect-square bg-gray-100 dark:bg-gray-900 overflow-hidden cursor-pointer" onClick={() => setViewMedia(url)}>
              <img src={url} alt="Portfolio item" className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]" />
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all pointer-events-none" />
            </div>
          );
        })}
      </div>

      {viewMedia && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4" onClick={() => setViewMedia(null)}>
          <button onClick={() => setViewMedia(null)} className="absolute top-6 right-6 text-white font-bold text-xl bg-white/10 hover:bg-white hover:text-black rounded-full w-10 h-10 flex items-center justify-center transition-colors shadow-lg backdrop-blur-sm z-[110]">
            &times;
          </button>
          <div className="relative max-w-6xl max-h-[90vh] w-full flex items-center justify-center" onClick={e => e.stopPropagation()}>
            {viewMedia.match(/\.(mp4|webm|ogg|mov)$/i) ? (
              <video src={viewMedia} controls autoPlay className="max-w-full max-h-[90vh] rounded-xl shadow-2xl outline-none" />
            ) : (
              <img src={viewMedia} alt="Expanded view" className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ArtistView({ profile, canMessage, onMessage, msgLoading, msgError }) {
  return (
    <div className="card p-6 flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <div className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center text-white font-black text-2xl">
          {(profile.display_name || '?')[0]}
        </div>
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">{profile.display_name}</h2>
          {profile.category && <p className="text-sm text-gray-400">{profile.category}</p>}
          {profile.location && <p className="text-xs text-gray-400">📍 {profile.location}</p>}
        </div>
      </div>

      {profile.bio && (
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-1">About</p>
          <p className="text-gray-700 dark:text-gray-300 text-sm">{profile.bio}</p>
        </div>
      )}

      {profile.skills?.length > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Skills</p>
          <div className="flex flex-wrap gap-2">
            {profile.skills.map(s => (
              <span key={s} className="text-xs bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 px-3 py-1 rounded-full">{s}</span>
            ))}
          </div>
        </div>
      )}

      {profile.gig_count > 0 && (
        <p className="text-sm text-gray-400">🎯 {profile.gig_count} gigs completed</p>
      )}

      <div className="flex items-center gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
        {/* Icon-only social buttons */}
        {profile.instagram && (
          <a href={`https://instagram.com/${profile.instagram.replace('@', '')}`}
            target="_blank" rel="noreferrer"
            title="Instagram"
            className="w-10 h-10 flex items-center justify-center rounded-xl border-2 border-pink-200 dark:border-pink-900 text-pink-500 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-900/30 transition-colors flex-shrink-0">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
            </svg>
          </a>
        )}
        {profile.portfolio_url && (
          <a href={profile.portfolio_url} target="_blank" rel="noreferrer"
            title="Portfolio"
            className="w-10 h-10 flex items-center justify-center rounded-xl border-2 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex-shrink-0">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
          </a>
        )}

        {/* Prominent Message button on the right */}
        {canMessage && (
          <button
            onClick={onMessage}
            disabled={msgLoading}
            className="ml-auto px-5 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-bold transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            {msgLoading ? 'Opening...' : 'Message'}
          </button>
        )}

        {!profile.instagram && !profile.portfolio_url && !canMessage && (
          <p className="text-xs text-gray-400 italic">No contact links added yet.</p>
        )}
      </div>

      {msgError && (
        <p className="text-xs text-red-500">{msgError}</p>
      )}
    </div>
  )
}

function BusinessView({ profile, canMessage, onMessage, msgLoading, msgError }) {
  return (
    <div className="card p-6 flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <div className="w-16 h-16 bg-blue-500 rounded-full flex items-center justify-center text-white font-black text-2xl">
          {(profile.business_name || '?')[0]}
        </div>
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">{profile.business_name}</h2>
          {profile.industry && <p className="text-sm text-gray-400">{profile.industry}</p>}
          {profile.location && <p className="text-xs text-gray-400">📍 {profile.location}</p>}
        </div>
      </div>

      {profile.description && (
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-1">About</p>
          <p className="text-gray-700 dark:text-gray-300 text-sm">{profile.description}</p>
        </div>
      )}

      <div className="flex items-center gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
        {/* Icon-only website button */}
        {profile.website && (
          <a href={profile.website} target="_blank" rel="noreferrer"
            title="Website"
            className="w-10 h-10 flex items-center justify-center rounded-xl border-2 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex-shrink-0">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
          </a>
        )}

        {/* Prominent Message button on the right */}
        {canMessage && (
          <button
            onClick={onMessage}
            disabled={msgLoading}
            className="ml-auto px-5 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-bold transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            {msgLoading ? 'Opening...' : 'Message'}
          </button>
        )}
      </div>

      {msgError && (
        <p className="text-xs text-red-500">{msgError}</p>
      )}
    </div>
  )
}
