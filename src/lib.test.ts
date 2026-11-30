import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MPA_VALUES, currentFloat, expectedSpillOff, fmtM3, fmtSigned, parseAmount, shiftDay, toDayKey } from './lib.ts'

test('MPA runs 40 to 120 in fives', () => {
  assert.equal(MPA_VALUES[0], 40)
  assert.equal(MPA_VALUES.at(-1), 120)
  assert.equal(MPA_VALUES.length, 17)
  assert.ok(MPA_VALUES.every((v) => v % 5 === 0))
})

test('order 23, job 22.5 leaves 0.5 expected', () => {
  assert.equal(expectedSpillOff(23, 22.5), 0.5)
  assert.equal(expectedSpillOff(23, null), null)
})

test('ordering short of the job gives a negative amount', () => {
  assert.equal(expectedSpillOff(22, 22.5), -0.5)
})

test('float only counts confirmed amounts', () => {
  const loads = [{ float_delta: 0.5 }, { float_delta: null }, { float_delta: -0.3 }, { float_delta: 0.1 }]
  assert.equal(currentFloat(1, loads), 1.3)
  assert.equal(currentFloat(0, []), 0)
})

test('no floating point dust', () => {
  assert.equal(expectedSpillOff(7.1, 6.9), 0.2)
  assert.equal(currentFloat(0.1, [{ float_delta: 0.2 }]), 0.3)
})

test('parsing keypad input', () => {
  assert.equal(parseAmount('22.5'), 22.5)
  assert.equal(parseAmount('22,5'), 22.5)
  assert.equal(parseAmount(' 7 '), 7)
  assert.equal(parseAmount(''), null)
  assert.equal(parseAmount('abc'), null)
  assert.equal(parseAmount('.'), null)
})

test('formatting', () => {
  assert.equal(fmtM3(23), '23')
  assert.equal(fmtM3(22.5), '22.5')
  assert.equal(fmtM3(0.25), '0.25')
  assert.equal(fmtM3(100), '100')
  assert.equal(fmtSigned(0.5), '+0.5')
  assert.equal(fmtSigned(-0.5), '−0.5')
  assert.equal(fmtSigned(0), '0')
})

test('day keys cross month and year ends', () => {
  assert.equal(shiftDay('2026-12-01', -1), '2026-11-30')
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01')
  assert.equal(toDayKey(new Date(2026, 11, 1, 23, 59)), '2026-12-01')
})
