/*
 * Lengths inside the messages of the domain and the store. Neither knows the units the user
 * picked, so a message carries its lengths as tags, in cm, and the view that shows it writes them
 * out (`formatMessage` in lib/units).
 */

/** What a length is to the reader: a bound is never rounded to a value that would be refused. */
export type LengthBound = 'min' | 'max'

const TAG = /\{\{(?:(min|max) (-?[\d.]+)|range (-?[\d.]+) (-?[\d.]+))\}\}/g

/** The smallest length allowed, in cm. */
export const minLengthTag = (cm: number): string => `{{min ${cm}}}`

/** The largest length allowed, in cm. */
export const maxLengthTag = (cm: number): string => `{{max ${cm}}}`

/** Both ends of the allowed range, in cm, read as "50 and 3000 cm". */
export const lengthRangeTag = (min: number, max: number): string => `{{range ${min} ${max}}}`

export interface LengthWriters {
  bound: (cm: number, bound: LengthBound) => string
  range: (min: number, max: number) => string
}

/** The message with each tag replaced by what `write` makes of it. */
export function replaceLengthTags(message: string, write: LengthWriters): string {
  return message.replace(TAG, (_, bound: LengthBound | undefined, cm: string, min: string, max: string) =>
    bound ? write.bound(Number(cm), bound) : write.range(Number(min), Number(max)),
  )
}
