import { useState } from "react"
import preview from "../../.storybook/preview.tsx"
import { Button } from "../../src/index.ts"

const meta = preview.meta({
  title: "Foundations/Motion",
  parameters: { controls: { disable: true } },
})

/** Short for what answers the hand, longer for what crosses the screen. */
export const Durations = meta.story({
  render: function Durations() {
    const [there, setThere] = useState(false)
    return (
      <div className="flex max-w-2xl flex-col gap-4">
        <Button className="self-start" onClick={() => setThere((before) => !before)}>
          Move them
        </Button>
        {[
          ["duration-fast ease-out", "120 ms", "A hover, a press"],
          ["duration-base ease-out", "180 ms", "A switch, a tab"],
          ["duration-slow ease-out", "240 ms", "A fold, a fade"],
          ["duration-deliberate ease-out", "320 ms", "A panel"],
          ["duration-deliberate ease-spring", "320 ms, spring", "What one drops or confirms"],
        ].map(([name = "", time, use]) => (
          <div key={name} className="flex flex-col gap-1">
            <span className="text-small text-secondary">{`${use} · ${name} · ${time}`}</span>
            <div className="rounded-full bg-sunken p-1">
              <div
                className={`h-5 w-12 rounded-full bg-primary transition-[translate] ${name} ${there ? "translate-x-[calc(36rem)] max-sm:translate-x-48" : ""}`}
              />
            </div>
          </div>
        ))}
      </div>
    )
  },
})
/** Nothing of these is left for who asked for less motion, or only a slow pulse. */
export const Animations = meta.story({
  render: function Animations() {
    const [round, setRound] = useState(0)
    return (
      <div className="flex flex-col items-start gap-4">
        <Button onClick={() => setRound((before) => before + 1)}>Play again</Button>
        <div key={round} className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ["animate-rise", "Arrives in a list"],
            ["animate-pop-in", "A menu opens"],
            ["animate-dialog-in", "A dialog opens"],
            ["animate-tile-in", "A tile is placed"],
            ["animate-toast-in", "A toast comes"],
            ["animate-flash", "Look here"],
            ["animate-pulse", "Awaited"],
            ["animate-rock", "At work"],
          ].map(([name = "", use]) => (
            <div key={name} className="flex flex-col items-center gap-3 p-2">
              <div className={`size-14 rounded-xl bg-primary ${name}`} />
              <span className="font-mono text-mono-sm text-primary">{name}</span>
              <span className="text-caption text-secondary">{use}</span>
            </div>
          ))}
        </div>
      </div>
    )
  },
})
