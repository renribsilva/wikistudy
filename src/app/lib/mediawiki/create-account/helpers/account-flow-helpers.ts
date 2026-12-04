import { DistributedLockLostError } from "../../lock-lease/classes-types";
import { verifyMediaWikiCredentials } from "../../auth-account/mw-auth";
import { decryptMwPassword } from "../../auth-account/helpers/mw-pw-crypto";

export type VerifyAccountResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

export async function verifyNewlyCreatedMediaWikiAccount(
  mwUsername: string,
  password: string,
  signal: AbortSignal,
): Promise<VerifyAccountResult> {
  if (signal.aborted) {
    throw new DistributedLockLostError();
  }

  console.info("[MediaWiki] Verificando login da conta recém-criada.");

  try {
    const authentication = await verifyMediaWikiCredentials(
      mwUsername,
      password,
      signal,
    );

    if (signal.aborted) {
      throw new DistributedLockLostError();
    }

    if (authentication.ok === false) {
      console.error("[MediaWiki] Login da conta recém-criada falhou:", {
        username: mwUsername,
        error: authentication.error,
      });

      return {
        ok: false,
        status: authentication.status,
        error: "A conta foi criada, mas a autenticação no MediaWiki falhou.",
      };
    }

    console.info("[MediaWiki] Login da conta recém-criada confirmado.");

    return { ok: true };
  } catch (err) {
    if (err instanceof DistributedLockLostError || signal.aborted) {
      throw new DistributedLockLostError();
    }
    throw err;
  }
}

export async function verifyExistingMediaWikiAccount(
  mwUsername: string,
  mwPasswordEncrypted: string,
  signal?: AbortSignal,
): Promise<VerifyAccountResult> {
  if (signal?.aborted) {
    throw new DistributedLockLostError();
  }

  let decryptedPassword: string;

  try {
    decryptedPassword = decryptMwPassword(mwPasswordEncrypted);
  } catch (err) {
    console.error("[MediaWiki] Falha ao descriptografar senha:", err);

    return {
      ok: false,
      status: 500,
      error:
        "Não foi possível recuperar a credencial da conta MediaWiki. Verifique a chave de criptografia.",
    };
  }

  try {
    // Auth-account
    const authentication = await verifyMediaWikiCredentials(
      mwUsername,
      decryptedPassword,
      signal,
    );

    if (signal?.aborted) {
      throw new DistributedLockLostError();
    }

    if (authentication.ok === false) {
      return {
        ok: false,
        status: authentication.status,
        error: authentication.error,
      };
    }

    return { ok: true };
  } catch (err) {
    if (err instanceof DistributedLockLostError || signal?.aborted) {
      throw new DistributedLockLostError();
    }
    throw err;
  } finally {
    decryptedPassword = "";
  }
}
