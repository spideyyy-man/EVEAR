/** Tries a download again after 1, 2 and 4 seconds: a phone's connection drops now and then. */
export async function again<T>(get: () => Promise<T>, giveUp: () => boolean = () => false, wait = 1000): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await get()
    } catch (e) {
      if (i === 3 || giveUp()) throw e
      await new Promise((r) => setTimeout(r, wait * 2 ** i))
    }
  }
}
