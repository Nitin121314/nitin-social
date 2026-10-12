import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/server/db/prisma";
import { compare } from "bcryptjs";

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        // 'identifier' can be mobile number, email, or username
        identifier: { label: "Mobile / Email / Username", type: "text" },
        password:   { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        if (!credentials?.identifier || !credentials?.password) {
          throw new Error("Please create your account");
        }

        const rawIdentifier = credentials.identifier;
        const identifier = String(rawIdentifier).trim().replace(/\s/g, "");

        // --- RATE LIMITING ---
        const { checkRateLimit, hashIdentifier, getClientIp } = await import("./rate-limit");
        const ip = getClientIp(req);
        
        const ipLimit = await checkRateLimit("login_ip", ip, 20, 15 * 60 * 1000);
        if (!ipLimit.success) throw new Error("Too many attempts. Please try again later.");

        const hashedId = hashIdentifier(identifier.toLowerCase());
        const accountLimit = await checkRateLimit("login_account", hashedId, 5, 15 * 60 * 1000);
        if (!accountLimit.success) throw new Error("Too many attempts. Please try again later.");
        // ---------------------

        // Generate possible mobile number formats (with/without country code)
        const possibleMobiles = Array.from(new Set([
          identifier,
          identifier.replace(/^\+91/, ""),
          identifier.replace(/^91/, ""),
          identifier.length === 10 ? "+91" + identifier : identifier,
          identifier.length === 10 ? "91" + identifier : identifier
        ]));

        // Look up by mobile number first, then email, then username
        let user;
        try {
          user = await db.user.findFirst({
            where: {
              OR: [
                { mobileNumber: { in: possibleMobiles } },
                { email: { equals: identifier, mode: "insensitive" } },
                { username: { equals: identifier, mode: "insensitive" } },
              ],
            },
            select: {
              id: true,
              name: true,
              email: true,
              username: true,
              image: true,
              password: true,
              mobileNumber: true,
            },
          });
        } catch (error: any) {
          console.error("Database connection error during login:", error);
          throw new Error("Database connection failed. Please ensure the database is running.");
        }

        // No account found for this identifier
        if (!user) {
          throw new Error("Please create your account");
        }

        // Account exists but has no password (e.g. OAuth-only account)
        if (!user.password) {
          throw new Error("Please create your account");
        }

        // â”€â”€ SECURE: bcrypt-only comparison â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        // Never compare plain-text. Always use bcrypt.compare().
        const isPasswordValid = await compare(credentials.password, user.password).catch(
          () => false
        );

        if (!isPasswordValid) {
          throw new Error("Incorrect password. Try again");
        }

        return {
          id:       user.id,
          email:    user.email ?? user.mobileNumber ?? "",
          name:     user.name,
          image:    user.image,
          username: user.username,   // â† include so session.user.username is populated
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      try {
        if (user) {
          token.id       = user.id;
          token.username = (user as { username?: string | null }).username ?? null;
        }
        return token;
      } catch (error) {
        console.error("JWT Callback Error:", error);
        throw error;
      }
    },
    async session({ token, session }) {
      try {
        if (token && session.user) {
          session.user.id       = token.id as string;
          session.user.username = (token.username as string | null | undefined) ?? null;
        }
        return session;
      } catch (error) {
        console.error("Session Callback Error:", error);
        throw error;
      }
    },
  },
};


