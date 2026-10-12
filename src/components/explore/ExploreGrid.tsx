"use client";

import { motion } from "framer-motion";

interface ExploreGridProps {
  posts: {
    id: string;
    media: { url: string; type: string }[];
    _count: { likes: number; comments: number };
  }[];
}

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.05 }
  }
};

const itemVariants = {
  hidden: { opacity: 0, scale: 0.9, y: 20 },
  show: { opacity: 1, scale: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } }
};

export function ExploreGrid({ posts }: ExploreGridProps) {
  return (
    <motion.div 
      variants={containerVariants as any}
      initial="hidden"
      animate="show"
      className="grid grid-cols-3 gap-1 md:gap-2"
    >
      {posts.map((post) => (
        <motion.div 
          key={post.id} 
          variants={itemVariants as any}
          className="relative aspect-square group cursor-pointer overflow-hidden rounded-md md:rounded-xl shadow-sm bg-zinc-900 border border-white/5"
        >
          {post.media.length > 0 ? (
            post.media[0]?.type === "IMAGE" ? (
              <img src={post.media[0].url} className="w-full h-full object-cover transform transition duration-500 group-hover:scale-110" alt="Post" />
            ) : post.media[0]?.type === "VIDEO" ? (
              <video src={post.media[0].url} className="w-full h-full object-cover transform transition duration-500 group-hover:scale-110" />
            ) : null
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-blue-500/20 to-purple-600/20 flex items-center justify-center p-2 text-center overflow-hidden">
              <p className="text-white/80 text-[10px] md:text-xs font-medium leading-tight line-clamp-4">
                {(post as any).caption || "Text Post"}
              </p>
            </div>
          )}
          
          {/* Overlay for likes/comments on hover */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-center justify-center gap-4 text-white font-semibold backdrop-blur-[2px]">
            <motion.div 
              initial={{ y: 10, opacity: 0 }}
              whileInView={{ y: 0, opacity: 1 }}
              className="flex items-center gap-1 drop-shadow-md"
            >
              <span className="text-xl">♥</span> {post._count.likes}
            </motion.div>
            <motion.div 
              initial={{ y: 10, opacity: 0 }}
              whileInView={{ y: 0, opacity: 1 }}
              className="flex items-center gap-1 drop-shadow-md"
            >
              <span className="text-xl">💬</span> {post._count.comments}
            </motion.div>
          </div>
        </motion.div>
      ))}
    </motion.div>
  );
}
