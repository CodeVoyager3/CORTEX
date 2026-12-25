'use client'

import React from 'react'
import { motion, useReducedMotion } from 'motion/react'

interface ResendRevealProps {
  children: React.ReactNode
  className?: string
  delay?: number
}

export function ResendReveal({ children, className, delay = 0 }: ResendRevealProps) {
  const prefersReduced = useReducedMotion()

  if (prefersReduced) {
    return <div className={className}>{children}</div>
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}
