export function splitEggQuantity(totalEggs, crateSize) {
  const eggs = Number(totalEggs);
  const size = Number(crateSize);
  if (!Number.isSafeInteger(eggs) || eggs < 0 || !Number.isSafeInteger(size) || size <= 0) {
    throw new Error("Egg quantity and crate size must be valid non-negative whole numbers.");
  }
  return { crates: String(Math.floor(eggs / size)), loose: String(eggs % size) };
}

export function combineEggQuantity(crates, loose, crateSize) {
  const crateCount = Number(crates);
  const looseCount = Number(loose);
  const size = Number(crateSize);
  if (String(crates ?? "").trim() === "" || String(loose ?? "").trim() === ""
    || !Number.isSafeInteger(size) || size <= 0
    || !Number.isSafeInteger(crateCount) || crateCount < 0
    || !Number.isSafeInteger(looseCount) || looseCount < 0) {
    throw new Error("Enter whole, non-negative crate and loose-egg quantities.");
  }
  if (looseCount >= size) {
    throw new Error(`Loose eggs must be fewer than ${size} (the configured crate size).`);
  }
  const total = crateCount * size + looseCount;
  if (!Number.isSafeInteger(total) || total > 2147483647) {
    throw new Error("The egg quantity exceeds the maximum supported total.");
  }
  return total;
}

export function formatEggQuantity(totalEggs, crateSize) {
  if (totalEggs == null || !Number.isSafeInteger(Number(totalEggs)) || Number(totalEggs) < 0) {
    return "—";
  }

  const eggs = Number(totalEggs);
  const size = Number(crateSize);
  if (!Number.isSafeInteger(size) || size <= 0) {
    return `${eggs.toLocaleString("en-NG")} ${eggs === 1 ? "egg" : "eggs"}`;
  }

  if (eggs === 0) return "0 eggs";

  const crates = Math.floor(eggs / size);
  const remainder = eggs % size;
  const parts = [];

  if (crates > 0) {
    parts.push(`${crates.toLocaleString("en-NG")} ${crates === 1 ? "crate" : "crates"}`);
  }
  if (remainder > 0 || crates === 0) {
    parts.push(`${remainder.toLocaleString("en-NG")} ${remainder === 1 ? "egg" : "eggs"}`);
  }

  return parts.join(", ");
}

export function restoreEggCollectionDraft(form, crateSize) {
  if ("goodCrates" in form) return form;
  const good = splitEggQuantity(Number(form.good || 0), crateSize);
  const cracked = splitEggQuantity(Number(form.cracked || 0), crateSize);
  return {
    ...form,
    goodCrates: good.crates,
    goodLoose: good.loose,
    crackedCrates: cracked.crates,
    crackedLoose: cracked.loose,
  };
}
