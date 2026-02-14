"use client"

import { useEffect, useState, useCallback } from "react"
import { supabase } from "@/lib/supabaseClient"

export default function Home() {
  const [user, setUser] = useState<any>(null)
  const [bookmarks, setBookmarks] = useState<any[]>([])
  const [title, setTitle] = useState("")
  const [url, setUrl] = useState("")
  const [loading, setLoading] = useState(true)
  const [hoveredStar, setHoveredStar] = useState<string | null>(null)

  // ================= AUTH =================
  useEffect(() => {
    const getUser = async () => {
      const { data } = await supabase.auth.getUser()
      setUser(data.user)
      setLoading(false)
    }

    getUser()

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null)
      }
    )

    return () => {
      listener.subscription.unsubscribe()
    }
  }, [])

  // ================= FETCH BOOKMARKS =================
  const fetchBookmarks = useCallback(async () => {
    if (!user) return

    const { data } = await supabase
      .from("bookmarks")
      .select("*")
      .eq("user_id", user.id)
      .order("is_favorite", { ascending: false })
      .order("created_at", { ascending: false })

    if (data) setBookmarks(data)
  }, [user])

  useEffect(() => {
    if (!user) return

    fetchBookmarks()

    const channel = supabase
      .channel(`user-bookmarks-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "bookmarks",
          filter: `user_id=eq.${user.id}`,
        },
        () => fetchBookmarks()
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [user, fetchBookmarks])

  // ================= ACTIONS =================
  const handleLogin = async () => {
    await supabase.auth.signInWithOAuth({ provider: "google" })
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    setUser(null)
    setBookmarks([])
  }

  const addBookmark = async () => {
    if (!title || !url || !user) return

    const temp = {
      id: crypto.randomUUID(),
      title,
      url,
      user_id: user.id,
      is_favorite: false,
      created_at: new Date().toISOString(),
    }

    setBookmarks((prev) => [temp, ...prev])
    setTitle("")
    setUrl("")

    const { data } = await supabase
      .from("bookmarks")
      .insert({
        title: temp.title,
        url: temp.url,
        user_id: user.id,
        is_favorite: false,
      })
      .select()
      .single()

    if (data) {
      setBookmarks((prev) =>
        prev.map((b) => (b.id === temp.id ? data : b))
      )
    }
  }

  const deleteBookmark = async (id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id))

    await supabase
      .from("bookmarks")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
  }

  const toggleFavorite = async (bookmark: any) => {
    const updated = !bookmark.is_favorite

    setBookmarks((prev) =>
      prev.map((b) =>
        b.id === bookmark.id ? { ...b, is_favorite: updated } : b
      )
    )

    // Clear hover state for this bookmark when toggling
    if (!updated) {
      setHoveredStar(null)
    }

    await supabase
      .from("bookmarks")
      .update({ is_favorite: updated })
      .eq("id", bookmark.id)
      .eq("user_id", user.id)
  }

  if (loading) return null

  // ================= SIGN IN PAGE =================
  if (!user) {
    return (
      <div
        className="min-h-screen flex items-center justify-center bg-cover bg-center"
        style={{ backgroundImage: "url('/bookmark-bg.jpg')" }}
      >
        <div className="bg-white/90 p-10 rounded-2xl shadow-2xl text-center max-w-md w-full">
          <h1 className="text-3xl font-bold mb-4">
            Smart Bookmark Manager
          </h1>

          <p className="text-gray-600 text-sm mb-6">
            Organize, manage, and access your favorite links effortlessly.
          </p>

          <button
            onClick={handleLogin}
            className="w-full bg-black text-white py-3 rounded-lg"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    )
  }

  // ================= MAIN PAGE =================
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-100 via-white to-blue-100 p-10">
      <div className="max-w-7xl mx-auto">

        <div className="flex justify-between items-center mb-12">
          <h1 className="text-3xl font-bold text-gray-800">
            Welcome, <span className="text-indigo-600">{user.email}</span>
          </h1>

          <button
            onClick={handleLogout}
            className="bg-gradient-to-r from-red-500 to-red-600 text-white px-6 py-2 rounded-full shadow-lg hover:scale-105 transition-all duration-300"
          >
            Logout
          </button>
        </div>

        <div className="bg-white/60 backdrop-blur-xl border border-white/40 shadow-xl rounded-2xl p-6 mb-12">
          <div className="flex gap-4">
            <input
              type="text"
              placeholder="Bookmark Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="flex-1 px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-400 outline-none"
            />
            <input
              type="text"
              placeholder="Bookmark URL"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="flex-1 px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-400 outline-none"
            />
            <button
              onClick={addBookmark}
              className="bg-gradient-to-r from-indigo-500 to-blue-500 text-white px-6 rounded-xl shadow-md hover:scale-105 transition-all duration-300"
            >
              Add
            </button>
          </div>
        </div>

        {bookmarks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center animate-fade-in">
            <div className="w-24 h-24 bg-indigo-100 rounded-full flex items-center justify-center mb-6 shadow-inner animate-bounce">
              <span className="text-4xl">🔖</span>
            </div>
            <h2 className="text-2xl font-semibold text-gray-700 mb-2">
              No bookmarks yet
            </h2>
            <p className="text-gray-500">
              Start building your personal bookmark collection.
            </p>
          </div>
        ) : (
          <>
            <div className="mb-8 text-center">
              <h2 className="text-3xl font-bold text-indigo-700 tracking-wide">
                My Bookmarks
              </h2>
              <p className="text-gray-600 mt-3 text-sm">
                Easily manage, organize, and access your important links anytime.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              {bookmarks.map((bookmark) => (
                <div
                  key={bookmark.id}
                  className="bg-white rounded-2xl p-6 border border-indigo-200 shadow-lg hover:shadow-2xl hover:-translate-y-2 transition-all duration-300"
                >
                  <h3 className="text-xl font-semibold mb-2 text-gray-800 font-serif">
                    {bookmark.title}
                  </h3>

                  <a
                    href={bookmark.url}
                    target="_blank"
                    className="text-sm break-all text-blue-600 hover:underline animate-pulse"
                  >
                    {bookmark.url}
                  </a>

                  <div className="flex justify-end gap-3 mt-6">
                    <button
                      onClick={() => toggleFavorite(bookmark)}
                      onMouseEnter={() => setHoveredStar(bookmark.id)}
                      onMouseLeave={() => setHoveredStar(null)}
                      className={`w-10 h-10 flex items-center justify-center rounded-xl shadow-md transition-colors duration-150 ${
                        bookmark.is_favorite
                          ? "bg-yellow-400 text-white"
                          : hoveredStar === bookmark.id
                          ? "bg-yellow-400 text-white"
                          : "bg-gray-100 text-gray-400"
                      }`}
                    >
                      ★
                    </button>
                    <button
                      onClick={() => deleteBookmark(bookmark.id)}
                      className="w-10 h-10 flex items-center justify-center rounded-xl bg-red-100 text-red-600 shadow-md transition-all duration-300 hover:bg-red-600 hover:text-white hover:scale-110"
                    >
                      🗑
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

      </div>
    </div>
  )
}