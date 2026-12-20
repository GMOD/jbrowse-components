/**
 * @jest-environment node
 */
import { macAppLocation } from './macAppLocation.ts'

const binary = (bundle: string) => `${bundle}/Contents/MacOS/JBrowse 2`
const writableExcept = (readOnly: string[]) => (dir: string) =>
  !readOnly.includes(dir)

test('a writable folder outside Applications is fine', () => {
  expect(
    macAppLocation(binary('/Users/me/Desktop/JBrowse 2.app'), () => true),
  ).toBe('ok')
})

test('the mounted disk image is transient', () => {
  expect(
    macAppLocation(
      binary('/Volumes/JBrowse 2/JBrowse 2.app'),
      writableExcept(['/Volumes/JBrowse 2']),
    ),
  ).toBe('transient')
})

test('a writable external drive under /Volumes is fine', () => {
  expect(
    macAppLocation(binary('/Volumes/Data/Apps/JBrowse 2.app'), () => true),
  ).toBe('ok')
})

test('a translocated copy is transient', () => {
  expect(
    macAppLocation(
      binary(
        '/private/var/folders/x/T/AppTranslocation/ABCD-1234/d/JBrowse 2.app',
      ),
      () => false,
    ),
  ).toBe('transient')
})

test('a folder the user cannot write is read-only', () => {
  expect(
    macAppLocation(
      binary('/Applications/JBrowse 2.app'),
      writableExcept(['/Applications']),
    ),
  ).toBe('read-only')
})
