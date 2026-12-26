import type { Colourway } from '../lib/products'

/** Native radios, so arrow keys and one Tab stop come free. The 32 to 44px target holds a smaller chip.
 * On a light ground set --pick; set --chip for another chip size. */
export function ColourRadios({
  name,
  colours,
  value,
  onChange,
  small = false,
}: {
  name: string
  colours: Colourway[]
  value: number
  onChange: (index: number) => void
  small?: boolean
}) {
  return (
    <fieldset className={small ? 'flex' : '-ml-1 flex gap-1'}>
      <legend className="sr-only">Colour</legend>
      {colours.map((c, i) => (
        <label
          key={c.name}
          title={c.name}
          className={`relative grid place-items-center ${small ? 'h-8 w-8' : 'h-11 w-11'}`}
        >
          <input
            type="radio"
            name={name}
            aria-label={c.name}
            checked={i === value}
            onChange={() => onChange(i)}
            className="peer absolute inset-0 cursor-pointer opacity-0"
          />
          <span
            aria-hidden
            className={`border border-current/25 outline-offset-2 outline-[var(--pick,#C9AD82)] transition-colors peer-checked:border-[var(--pick,#C9AD82)] peer-checked:outline-1 peer-focus-visible:outline-3 ${
              small ? 'h-[14px] w-[14px]' : 'h-[var(--chip,36px)] w-[var(--chip,36px)]'
            }`}
            style={{ background: c.hex }}
          />
        </label>
      ))}
    </fieldset>
  )
}
