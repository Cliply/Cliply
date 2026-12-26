"use client"

import { systemApi } from "@/lib/api"
import { motion } from "framer-motion"
import { ArrowRight } from "lucide-react"
import { Link } from "react-router-dom"

type MenuItem = {
  label: string
  href?: string
  external?: boolean
  badge?: boolean
  onClick?: () => void
}

function MenuLabelText({
  label,
  badge
}: {
  label: string
  badge?: boolean
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{label}</span>
      {badge && (
        <span
          aria-hidden="true"
          className="size-1.5 shrink-0 rounded-full bg-cyan-500 dark:bg-cyan-400"
        />
      )}
    </span>
  )
}

interface MenuVerticalProps {
  menuItems: MenuItem[]
  color?: string
  skew?: number
}

export const MenuVertical = ({
  menuItems = [],
  color = "#0891b2",
  skew = 0
}: MenuVerticalProps) => {
  return (
    <div className="flex w-fit flex-col gap-2 px-4">
      {menuItems.map((item, index) => (
        <motion.div
          key={`${item.href || item.label}-${index}`}
          data-popover-form-trigger={item.onClick ? "" : undefined}
          className="group/nav flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300"
          initial="initial"
          whileHover="hover"
          onClick={item.onClick}
        >
          <motion.div
            variants={{
              initial: { x: "-100%", color: "inherit", opacity: 0 },
              hover: { x: 0, color, opacity: 1 }
            }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="z-0"
          >
            <ArrowRight strokeWidth={2} className="size-4" />
          </motion.div>

          {item.external && item.href ? (
            <motion.a
              href={item.href}
              target="_blank"
              onClick={(event) => { event.preventDefault(); void systemApi.openExternal(event.currentTarget.href) }}
              rel="noopener noreferrer"
              variants={{
                initial: { x: -20, color: "inherit" },
                hover: { x: 0, color, skewX: skew }
              }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="font-medium text-sm no-underline"
              style={{
                fontFamily:
                  'Geist Mono, ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", Menlo, monospace'
              }}
            >
              <MenuLabelText label={item.label} badge={item.badge} />
            </motion.a>
          ) : item.href ? (
            <Link to={item.href}>
              {/*
                inline-block is load-bearing. The variants translate the label
                by -20 so it sits under the arrow until hover, and a transform
                does nothing to a non-replaced inline element. In the other two
                branches this element is a flex item and gets blockified for
                free; here it is wrapped in a Link, stays inline, and an
                internal route was the only item in the menu that never moved.
              */}
              <motion.span
                variants={{
                  initial: { x: -20, color: "inherit" },
                  hover: { x: 0, color, skewX: skew }
                }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="inline-block font-medium text-sm no-underline"
                style={{
                  fontFamily:
                    'Geist Mono, ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", Menlo, monospace'
                }}
              >
                <MenuLabelText label={item.label} badge={item.badge} />
              </motion.span>
            </Link>
          ) : (
            <motion.span
              variants={{
                initial: { x: -20, color: "inherit" },
                hover: { x: 0, color, skewX: skew }
              }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="font-medium text-sm no-underline"
              style={{
                fontFamily:
                  'Geist Mono, ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", Menlo, monospace'
              }}
            >
              <MenuLabelText label={item.label} badge={item.badge} />
            </motion.span>
          )}
        </motion.div>
      ))}
    </div>
  )
}
