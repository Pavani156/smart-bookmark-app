# Smart Bookmark App

A simple bookmark manager built with Next.js (App Router), Supabase, and Tailwind CSS. Users can sign in with Google OAuth, add bookmarks, and manage them with real-time updates across multiple tabs.

## Features

- ✅ Google OAuth authentication (no email/password)
- ✅ Add bookmarks with URL and title
- ✅ Private bookmarks (users can only see their own bookmarks)
- ✅ Real-time updates across multiple tabs
- ✅ Delete bookmarks
- ✅ Toggle favorite status for bookmarks

## Tech Stack

- **Next.js 16** (App Router)
- **Supabase** (Authentication, Database, Realtime)
- **Tailwind CSS** (Styling)
- **TypeScript**

## Getting Started

### Prerequisites

- Node.js 18+ installed
- A Supabase account and project

### Setup

1. Clone the repository:
```bash
git clone <your-repo-url>
cd smart-bookmark-app
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
Create a `.env.local` file in the root directory:
```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

4. Set up Supabase:

   a. **Create the bookmarks table:**
   ```sql
   CREATE TABLE bookmarks (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
     title TEXT NOT NULL,
     url TEXT NOT NULL,
     is_favorite BOOLEAN DEFAULT false,
     created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
   );
   ```

   b. **Enable Row Level Security (RLS):**
   ```sql
   ALTER TABLE bookmarks ENABLE ROW LEVEL SECURITY;
   ```

   c. **Create RLS policies:**
   ```sql
   -- Users can only see their own bookmarks
   CREATE POLICY "Users can view own bookmarks"
     ON bookmarks FOR SELECT
     USING (auth.uid() = user_id);

   -- Users can only insert their own bookmarks
   CREATE POLICY "Users can insert own bookmarks"
     ON bookmarks FOR INSERT
     WITH CHECK (auth.uid() = user_id);

   -- Users can only update their own bookmarks
   CREATE POLICY "Users can update own bookmarks"
     ON bookmarks FOR UPDATE
     USING (auth.uid() = user_id);

   -- Users can only delete their own bookmarks
   CREATE POLICY "Users can delete own bookmarks"
     ON bookmarks FOR DELETE
     USING (auth.uid() = user_id);
   ```

   d. **Enable Realtime:**
   - Go to Database → Replication in your Supabase dashboard
   - Enable replication for the `bookmarks` table

   e. **Set up Google OAuth:**
   - Go to Authentication → Providers in your Supabase dashboard
   - Enable Google provider
   - Add your Google OAuth credentials (Client ID and Client Secret)
   - Add your redirect URL: `https://your-project-url.supabase.co/auth/v1/callback`

5. Run the development server:
```bash
npm run dev
```

6. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Deployment

### Deploy to Vercel

1. Push your code to GitHub
2. Import your repository in Vercel
3. Add your environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Deploy!

**Important:** Make sure to update your Supabase redirect URLs to include your Vercel domain:
- Go to Authentication → URL Configuration in Supabase
- Add your Vercel URL to the "Redirect URLs" list

## Problems Encountered and Solutions

### 1. **Privacy Issue: Users Could See All Bookmarks**

**Problem:** Initially, the `fetchBookmarks` function was fetching all bookmarks from the database without filtering by `user_id`. This meant User A could see User B's bookmarks, violating the privacy requirement.

**Solution:** 
- Added `.eq("user_id", user.id)` filter to the query in `fetchBookmarks`
- Implemented Row Level Security (RLS) policies in Supabase to enforce data privacy at the database level
- Added user ownership checks in `deleteBookmark` and `toggleFavorite` functions using `.eq("user_id", user.id)`

**Code Fix:**
```typescript
const fetchBookmarks = async () => {
  if (!user) return
  
  const { data, error } = await supabase
    .from("bookmarks")
    .select("*")
    .eq("user_id", user.id)  // Added this filter
    .order("is_favorite", { ascending: false })
    .order("created_at", { ascending: false })
  // ...
}
```

### 2. **Realtime Subscription Listening to All Changes**

**Problem:** The realtime subscription was listening to ALL changes in the bookmarks table, not just the current user's bookmarks. This caused unnecessary updates and potential privacy concerns.

**Solution:** 
- Added a filter to the realtime subscription to only listen to changes for the current user's bookmarks
- Used a unique channel name per user to avoid conflicts

**Code Fix:**
```typescript
const channel = supabase
  .channel(`realtime-bookmarks-${user.id}`)
  .on(
    "postgres_changes",
    {
      event: "*",
      schema: "public",
      table: "bookmarks",
      filter: `user_id=eq.${user.id}`,  // Added this filter
    },
    () => {
      fetchBookmarks()
    }
  )
  .subscribe()
```

### 3. **Security Issues: Missing User Ownership Checks**

**Problem:** The `deleteBookmark` and `toggleFavorite` functions didn't verify that the bookmark belonged to the current user before performing operations. A malicious user could potentially delete or modify other users' bookmarks if they knew the bookmark ID.

**Solution:** 
- Added `.eq("user_id", user.id)` to both delete and update queries
- This ensures users can only modify their own bookmarks, even if they somehow get access to another user's bookmark ID

**Code Fix:**
```typescript
const deleteBookmark = async (id: string) => {
  if (!user) return
  
  const { error } = await supabase
    .from("bookmarks")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)  // Added ownership check
  // ...
}
```

### 4. **Missing URL Validation**

**Problem:** Users could add invalid URLs or non-URL strings as bookmarks, which would create broken links.

**Solution:** 
- Added basic URL validation using the native `URL` constructor
- Shows an alert to the user if the URL is invalid

**Code Fix:**
```typescript
const addBookmark = async () => {
  if (!title || !url) return
  
  // Basic URL validation
  try {
    new URL(url)
  } catch {
    alert("Please enter a valid URL (e.g., https://example.com)")
    return
  }
  // ...
}
```

### 5. **Error Handling**

**Problem:** The original code didn't handle errors from Supabase operations, making it difficult to debug issues and provide user feedback.

**Solution:** 
- Added error handling with `try-catch` blocks and error checking
- Added user-friendly error messages via alerts
- Added console.error for debugging

## Database Schema

```sql
bookmarks
├── id (UUID, Primary Key)
├── user_id (UUID, Foreign Key → auth.users)
├── title (TEXT)
├── url (TEXT)
├── is_favorite (BOOLEAN)
└── created_at (TIMESTAMP)
```

## Security Considerations

- **Row Level Security (RLS):** Enabled on the bookmarks table to ensure users can only access their own data
- **Client-side filtering:** Additional user_id filters in queries as a defense-in-depth measure
- **OAuth only:** No email/password authentication to reduce attack surface
- **User ownership checks:** All operations verify user ownership before execution

## Troubleshooting

### "Failed to update/delete bookmark" Errors

If you're getting errors when trying to update or delete bookmarks, it's most likely an RLS (Row Level Security) policy issue. Here's how to fix it:

1. **Check if RLS is enabled:**
   - Go to your Supabase dashboard → Database → Tables → bookmarks
   - Make sure "Enable RLS" is toggled ON

2. **Verify RLS policies exist:**
   - Go to Database → Tables → bookmarks → Policies
   - You should see 4 policies:
     - "Users can view own bookmarks" (SELECT)
     - "Users can insert own bookmarks" (INSERT)
     - "Users can update own bookmarks" (UPDATE)
     - "Users can delete own bookmarks" (DELETE)

3. **Run the setup SQL:**
   - Use the `supabase-setup.sql` file included in this repository
   - Copy and paste it into your Supabase SQL Editor and run it
   - This will create/update all necessary policies

4. **Check the browser console:**
   - Open Developer Tools (F12)
   - Look for error messages in the Console tab
   - The error will show details about what's failing

5. **Verify user authentication:**
   - Make sure you're logged in
   - Check that `user.id` matches the `user_id` in your bookmarks
   - The app logs this information to the console when operations fail

**Quick Fix:** If policies are missing, run this in Supabase SQL Editor:
```sql
-- See supabase-setup.sql for the complete setup script
```

### Realtime Not Working

If changes don't appear in other tabs:

1. **Enable Realtime:**
   - Go to Database → Replication in Supabase dashboard
   - Find the `bookmarks` table
   - Toggle it ON

2. **Check subscription status:**
   - Open browser console (F12)
   - Look for "Subscription status" messages
   - Should show "SUBSCRIBED"

### Google OAuth Not Working

1. **Check redirect URLs:**
   - Go to Authentication → URL Configuration
   - Add your app URL to "Redirect URLs"
   - For local dev: `http://localhost:3000`
   - For production: `https://your-vercel-url.vercel.app`

2. **Verify OAuth credentials:**
   - Make sure Google Client ID and Secret are correct
   - Check that OAuth consent screen is configured in Google Cloud Console

## Future Improvements

- Add bookmark editing functionality
- Add bookmark categories/tags
- Add search functionality
- Add bookmark import/export
- Add better error handling with toast notifications
- Add loading states for better UX
- Add bookmark preview/thumbnail images

## License

MIT
