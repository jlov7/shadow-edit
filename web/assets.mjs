export const portable=false
export function fixture(path) {
  return fetch(path,{redirect:'error'})
}
