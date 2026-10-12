# NITIN SOCIAL - COMPLETE PROJECT HANDOVER

## PART 1 — COMPLETE FEATURE INVENTORY
- **Authentication:** Credentials-based Login, Registration/Sign-up.
- **Password Recovery:** Forgot Password flow, Twilio OTP request and verification, Secure password reset.
- **User Profile:** View profiles, Edit Profile (bio, links, photo), Post count, Follower/Following counts.
- **Home/Feed:** Infinite scrolling feed of personalized posts and story tray.
- **Search & Explore:** Discover page, user search, hashtag search.
- **Reels:** Dedicated short-video reels tab, vertical scrolling, reel creation.
- **Messages:** Real-time chat UI, conversation list, Giphy integration, emoji picker.
- **Notifications:** Dropdown and dedicated page for likes, comments, and follows.
- **Create Post:** Media composer for images/videos, caption entry, location tagging, collaborator tagging.
- **Engagement:** Post/Reel Likes, Nested Comments, Comment Likes.
- **Social Graph:** Follow/Unfollow system, Block/Mute (schema support).
- **Saved Posts & Collections:** Save posts to collections.
- **Stories & Highlights:** 24h stories, Profile highlight trays, Custom highlight covers.
- **Settings & Privacy:** Theme toggling (Dark/Light), Notification preferences, Activity status toggle.
- **Content & Media:** AWS S3 or Local Uploads (via API routes).

## PART 2 — COMPLETE PAGE/ROUTE LIST

### Frontend Pages (App Router)
- \/login\ - Login page with mobile/username/email inputs.
- \/signup\ - Registration page.
- \/forgot-password\ - OTP-based password recovery.
- \/feed\ - Main home feed (default authenticated route).
- \/explore\ - Discover content and search.
- \/reels\ - Reels video feed.
- \/reels/create\ - Upload new reels.
- \/messages\ - Inbox and conversation list.
- \/messages/[conversationId]\ - Active chat interface.
- \/notifications\ - Full notifications history.
- \/settings\ - User preferences.
- \/[username]\ - Dynamic user profile page.
- \/p/[postId]\ - Single post detail view.

### API Routes
- \/api/auth/[...nextauth]\ - NextAuth core authentication handler.
- \/api/auth/register\ - Creates new users and hashes passwords.
- \/api/auth/forgot-password/request-otp\ - Generates and sends SMS OTP via Twilio.
- \/api/auth/forgot-password/verify-otp\ - Validates OTP.
- \/api/auth/forgot-password/reset\ - Updates user password securely.
- \/api/upload\ - Handles media uploads.
- \/api/users/search\ - User search endpoint.

### Server Actions & Queries
- \src/server/queries/*\ - Data access layer (Feed, Profile, Reels, Stories).

## PART 3 — DATABASE (Prisma Schema)
### Core Models
- **User**: Core identity. Contains \id\, \username\, \email\, \mobileNumber\, \password\, \ole\.
- **Profile**: Extended user details (\io\, \gender\, \website\, \isVerified\).
- **UserSettings**: Preferences for notifications, theme, privacy.
- **Post / PostMedia**: User posts with related images/videos, location, captions.
- **Comment / CommentLike**: Nested comments and comment engagement.
- **PostLike / ReelLike**: Engagement tracking.
- **Follow**: Social graph tracking follower/following relationships.
- **BlockedUser / MutedUser**: Content moderation.
- **Reel**: Short-form video posts.
- **Story / StoryView / StoryReaction**: Ephemeral content.
- **Highlight / HighlightStory**: Permanent collections of past stories.
- **Message / ConversationMember**: Direct messaging system.
- **Notification**: Alerts for user activity.
- **Hashtag / PostHashtag / ReelHashtag**: Content categorization.
- **SavedPost / Collection**: User's private saved content.

*(Note: The schema is fully documented in \prisma/schema.prisma\. No destructive schema changes were made during this handover).*

## PART 4 — AUTHENTICATION
- **Library:** NextAuth.js (v4) / Auth.js.
- **Strategy:** JSON Web Token (JWT).
- **Provider:** Custom \CredentialsProvider\.
- **Login Flow:** Users can log in using \mobileNumber\, \email\, or \username\ (case-insensitive). Passwords are verified via \cryptjs\.
- **Password Hashing:** \crypt.hash\ with salt rounds (typically 10/12).
- **Recent Bug Fix:** The application previously suffered a redirect loop to \/api/auth/error\ on successful login. This was caused by the presence of \PrismaAdapter(db)\ in \uthOptions\. Since NextAuth forces an implicit database query via the adapter when enabled, and we were supplying a \mobileNumber\ into NextAuth's strict \email\ field, the query failed and crashed the callback route. Removing the \PrismaAdapter\ perfectly resolved this, restoring normal JWT routing.
- **OTP Flow:** Twilio is configured to send OTPs for password recovery. The identifiers are stripped of spaces for strict DB matching.

## PART 5 — UI/UX
- **Design System:** Tailwind CSS + Shadcn UI + Lucide Icons.
- **Layout:** Responsive. Bottom tab bar on mobile, left sidebar on desktop (\Navbar.tsx\).
- **Theming:** \
ext-themes\ provides Dark/Light/System toggles. Currently defaults to dark mode.
- **Components:** High use of \@radix-ui\ primitives (Tabs, Dialogs, Modals, Dropdowns).
- **Interactions:** Infinite scrolling (\InfiniteFeed\), optimistic UI updates for likes/follows, Framer Motion for animations.

## PART 6 — TECH STACK
- **Framework:** Next.js 16.3.4 (App Router)
- **React:** 19.2.8
- **TypeScript:** 5.x
- **Database ORM:** Prisma 6.4.0
- **Database Engine:** PostgreSQL
- **Authentication:** NextAuth 4.24.15 + bcryptjs 3.0.3
- **Styling:** Tailwind CSS 4 + Class Variance Authority
- **UI Libraries:** Shadcn UI, Base UI, Radix UI, Framer Motion
- **Icons:** Lucide React
- **Forms/Validation:** Zod

## PART 7 — PROJECT FILE STRUCTURE
\\\	ext
NITIN/
├── prisma/
│   └── schema.prisma        (Database schema and models)
├── public/                  (Static assets, default avatars, uploads)
├── src/
│   ├── app/                 (Next.js App Router Pages & API Routes)
│   │   ├── api/             (Backend REST/Auth endpoints)
│   │   ├── login/           (Authentication views)
│   │   ├── feed/            (Main authenticated view)
│   │   ├── messages/        (DM views)
│   │   └── [username]/      (Dynamic profile views)
│   ├── components/          (React Components)
│   │   ├── feed/            (Post cards, composer, stories)
│   │   ├── layout/          (Navbar, Sidebar, MainContent wrapper)
│   │   ├── messages/        (Chat UI, Inbox)
│   │   ├── profile/         (Highlight tray, edit profile modal)
│   │   ├── providers/       (Auth, Theme, Language context providers)
│   │   └── ui/              (Shadcn primitive components)
│   ├── lib/                 (Utilities, auth options, generic helpers)
│   └── server/              (Server-side logic)
│       ├── db/              (Prisma client instantiation)
│       └── queries/         (Database fetch logic for features)
├── .env.example             (Template for environment variables)
├── components.json          (Shadcn UI config)
├── next.config.ts           (Next.js config)
├── package.json             (Dependencies and scripts)
├── tailwind.config.ts       (Tailwind styling config)
└── tsconfig.json            (TypeScript config)
\\\

## PART 8 — ENVIRONMENT VARIABLES
*(Values redacted for security)*
\\\env
DATABASE_URL=<REDACTED>
NEXTAUTH_SECRET=<REDACTED>
NEXTAUTH_URL=<REDACTED>
TWILIO_ACCOUNT_SID=<REDACTED>
TWILIO_AUTH_TOKEN=<REDACTED>
TWILIO_PHONE_NUMBER=<REDACTED>
NEXT_PUBLIC_APP_URL=<REDACTED>
\\\

## PART 9 — CURRENT STATUS
- **Fully Working:** Login, Registration, Password Recovery (OTP), Feed rendering, Profile viewing, Story tray, Reels feed, Database connectivity, UI theming.
- **Recently Fixed:** Authentication callback crash, Forgot-Password space-stripping bug, Messaging page runtime error.
- **Pending/TODOs:** Some advanced video transcoding for Reels, extensive WebSocket real-time chat (currently polling/refresh based), push notifications integration.

## PART 10 — RECENT CHANGES (Chronological)
1. **Profile Highlights Update:** Added custom highlight covers and story trays to dynamic profiles.
2. **Reels & Media:** Finalized the reels feed and post media composer upgrades.
3. **Messaging Fix:** Debugged and resolved a "Something went wrong" runtime error in \/messages\ by fixing database query structures for conversations.
4. **Login Fix (Mobile/Case):** Implemented case-insensitive lookups for email/username and added an array of permutations (e.g., +91, 91) to catch all mobile login attempts.
5. **Forgot Password Fix:** Stripped whitespace from OTP inputs to ensure exact matches with the database.
6. **Authentication Crash Fix:** Removed \PrismaAdapter\ to prevent NextAuth from crashing during the JWT callback phase when looking up users without emails.

## PART 11 — DATA SAFETY REPORT
- **Existing User Data:** NO user data was changed.
- **Posts/Messages/Media:** NO posts, messages, or media were changed or deleted.
- **Existing Records:** NO existing application records were deleted.
- **Test Records:** ONE temporary test user (\	est_auth_user\, mobile: \9999999999\) was safely created to isolate the login bug without risking real accounts.
- **Test Record Removal:** The temporary test user was **PERMANENTLY AND SAFELY DELETED** via a targeted Prisma script using its exact UUID. Verified nonexistent.
- **Schema/Migrations:** NO \prisma db push\, \prisma migrate\, or \prisma db reset\ commands were executed. The schema is untouched.
