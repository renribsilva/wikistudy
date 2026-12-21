import { db } from "../../databases/mediawiki-database/db";

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type CreatedMwAccount = {
  username: string;
  password: string;
  mwUserId: number | null;
  alreadyVerified?: boolean;
  recovered?: boolean;
};
