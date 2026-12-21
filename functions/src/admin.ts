import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { setGlobalOptions } from "firebase-functions/options";

initializeApp();
export const db = getFirestore();
export const REGION = "asia-south1";
setGlobalOptions({ region: REGION, maxInstances: 10 });
