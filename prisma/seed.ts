import { PrismaClient } from '@prisma/client'
import { hash } from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const password = "password123" // Replace with a secure password in production

  console.log("Seeding database...")

  // Create a default user
  const user = await prisma.user.upsert({
    where: { email: 'test@nitin.com' },
    update: {},
    create: {
      email: 'test@nitin.com',
      name: 'Nitin User',
      username: 'nitin_user',
      password: password, // In a real app, hash this: await hash(password, 12)
      profile: {
        create: {
          bio: 'Welcome to my Nitin profile!',
          website: 'https://nitin.com',
          isVerified: true
        }
      },
      settings: {
        create: {
          theme: 'dark'
        }
      }
    },
  })

  console.log(`Created user: ${user.username}`)
  console.log("Database seeding completed.")
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (e) => {
    console.error(e)
    await prisma.$disconnect()
    process.exit(1)
  })
