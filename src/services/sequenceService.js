import { doc, runTransaction } from "firebase/firestore";
import { db } from "../firebase/firebase.js";

const STARTING_SEQUENCES = {
  PRD: 10001,
  CUS: 10001,
  ORD: 10001,
  PAY: 10001,
  REV: 10001,
  CAT: 10001,
  ACT: 10001,
  CRT: 10001,
};

export async function getNextBusinessId(prefix) {
  const sanitizedPrefix = (prefix || "").toUpperCase();
  const counterDocRef = doc(db, "counters", sanitizedPrefix);

  try {
    const nextSeq = await runTransaction(db, async (transaction) => {
      const counterDoc = await transaction.get(counterDocRef);
      let currentSeq;

      if (!counterDoc.exists()) {
        currentSeq = STARTING_SEQUENCES[sanitizedPrefix] || 10001;
        transaction.set(counterDocRef, {
          prefix: sanitizedPrefix,
          currentValue: currentSeq,
          updatedAt: new Date(),
        });
      } else {
        const data = counterDoc.data();
        currentSeq = (data.currentValue || STARTING_SEQUENCES[sanitizedPrefix] || 10001) + 1;
        transaction.update(counterDocRef, {
          currentValue: currentSeq,
          updatedAt: new Date(),
        });
      }

      return currentSeq;
    });

    return `${sanitizedPrefix}-${nextSeq}`;
  } catch (error) {
    console.warn(`Counter transaction failed for ${sanitizedPrefix}, using fallback:`, error);
    const randomSuffix = Math.floor(100 + Math.random() * 900);
    return `${sanitizedPrefix}-${Date.now()}${randomSuffix}`;
  }
}
