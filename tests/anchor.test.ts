// TrustEscrow test suite v3: real waiting, and checks WHY actions are blocked.

const LAMPORTS = web3.LAMPORTS_PER_SOL;
const AMOUNT = new BN(LAMPORTS / 100); // 0.01 SOL per escrow

// Playground has no setTimeout, so we wait by looping until the time is up.
// This freezes the test briefly, which is fine here.
const sleep = async (ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // just waiting
  }
};

// Keeps checking until the condition is true (the network can lag a few seconds).
async function waitUntil(readValue, isGood, label) {
  let last;
  for (let i = 0; i < 30; i++) {
    try {
      last = await readValue();
      if (isGood(last)) return last;
    } catch (err) {
      last = "read error: " + (err.message || err);
    }
    await sleep(1000);
  }
  throw new Error("CHECK FAILED: " + label + " (last seen: " + last + ")");
}

async function setupEscrow() {
  const buyer = pg.wallet.publicKey;
  const sellerKp = new web3.Keypair();
  const arbiterKp = new web3.Keypair();
  const escrowId = new BN(Date.now() * 1000 + Math.floor(Math.random() * 1000));
  const deadline = new BN(Math.floor(Date.now() / 1000) + 3600);

  const [escrow] = web3.PublicKey.findProgramAddressSync(
    [
      Buffer.from("escrow"),
      buyer.toBuffer(),
      escrowId.toArrayLike(Buffer, "le", 8),
    ],
    pg.PROGRAM_ID
  );

  await pg.program.methods
    .createEscrow(escrowId, AMOUNT, deadline)
    .accounts({
      escrow,
      buyer,
      seller: sellerKp.publicKey,
      arbiter: arbiterKp.publicKey,
      systemProgram: web3.SystemProgram.programId,
    })
    .rpc();

  return { buyer, sellerKp, arbiterKp, escrow };
}

const accept = (e) =>
  pg.program.methods
    .accept()
    .accounts({ escrow: e.escrow, seller: e.sellerKp.publicKey })
    .signers([e.sellerKp])
    .rpc();

const fund = (e) =>
  pg.program.methods
    .fund()
    .accounts({
      escrow: e.escrow,
      buyer: e.buyer,
      systemProgram: web3.SystemProgram.programId,
    })
    .rpc();

const markDelivered = (e) =>
  pg.program.methods
    .markDelivered()
    .accounts({ escrow: e.escrow, seller: e.sellerKp.publicKey })
    .signers([e.sellerKp])
    .rpc();

// "nonce" makes a repeat attempt a different transaction, so Solana does not
// reject it as a duplicate before the contract gets to judge it.
const release = (e, nonce = 0) =>
  pg.program.methods
    .confirmAndRelease()
    .accounts({
      escrow: e.escrow,
      buyer: e.buyer,
      seller: e.sellerKp.publicKey,
    })
    .preInstructions(
      nonce
        ? [web3.ComputeBudgetProgram.setComputeUnitLimit({ units: 200000 + nonce })]
        : []
    )
    .rpc();

const dispute = (e) =>
  pg.program.methods
    .raiseDispute()
    .accounts({ escrow: e.escrow, signer: e.buyer })
    .rpc();

const resolve = (e, toSeller, signerKp) =>
  pg.program.methods
    .resolveDispute(toSeller)
    .accounts({
      escrow: e.escrow,
      arbiter: signerKp.publicKey,
      buyer: e.buyer,
      seller: e.sellerKp.publicKey,
    })
    .signers([signerKp])
    .rpc();

const refundAfterDeadline = (e) =>
  pg.program.methods
    .refundAfterDeadline()
    .accounts({ escrow: e.escrow, buyer: e.buyer })
    .rpc();

const readStatus = async (e) =>
  Object.keys(
    (await pg.program.account.escrow.fetch(e.escrow, "confirmed")).status
  )[0];

const waitForStatus = (e, expected) =>
  waitUntil(
    () => readStatus(e),
    (s) => s === expected,
    "status should be " + expected
  );

const balanceOf = (pk) => pg.connection.getBalance(pk, "confirmed");

// Passes only if the contract refuses AND gives the reason we expect.
async function mustFail(promise, expectedError, label) {
  try {
    await promise;
  } catch (err) {
    const text = [
      err.message,
      JSON.stringify(err.error || {}),
      (err.logs || []).join(" "),
    ].join(" ");
    if (text.includes(expectedError)) {
      console.log("  BLOCKED as expected (" + expectedError + "): " + label);
      return;
    }
    throw new Error(
      "BLOCKED, BUT FOR THE WRONG REASON: " +
        label +
        " | got: " +
        String(err.message).slice(0, 300)
    );
  }
  throw new Error("SHOULD HAVE FAILED but succeeded: " + label);
}

function check(condition, message) {
  if (!condition) throw new Error("CHECK FAILED: " + message);
}

describe("TrustEscrow", function () {
  this.timeout(300000);

  it("1. happy path: create, accept, fund, deliver, release", async () => {
    const e = await setupEscrow();
    await waitForStatus(e, "created");

    await accept(e);
    await waitForStatus(e, "accepted");

    const before = await balanceOf(e.escrow);
    await fund(e);
    await waitForStatus(e, "funded");
    const after = await waitUntil(
      () => balanceOf(e.escrow),
      (b) => b > before,
      "escrow balance should rise"
    );
    check(
      after - before === AMOUNT.toNumber(),
      "escrow should hold exactly the funded amount"
    );

    await markDelivered(e);
    await waitForStatus(e, "delivered");

    await release(e);
    await waitForStatus(e, "released");
    const sellerBalance = await waitUntil(
      () => balanceOf(e.sellerKp.publicKey),
      (b) => b > 0,
      "seller should be paid"
    );
    check(
      sellerBalance === AMOUNT.toNumber(),
      "seller should receive exactly the amount"
    );
    console.log("  PASS: seller received", sellerBalance, "lamports");
  });

  it("2. blocks a second release (double payment)", async () => {
    const e = await setupEscrow();
    await accept(e);
    await fund(e);
    await markDelivered(e);
    await release(e);
    await waitForStatus(e, "released");
    // nonce = 7 makes this a different transaction from the first release
    await mustFail(release(e, 7), "InvalidStatus", "second release");
    const sellerBalance = await balanceOf(e.sellerKp.publicKey);
    check(sellerBalance === AMOUNT.toNumber(), "seller must be paid only once");
  });

  it("3. blocks someone who is not the seller from accepting", async () => {
    const e = await setupEscrow();
    await waitForStatus(e, "created");
    const attacker = new web3.Keypair();
    await mustFail(
      pg.program.methods
        .accept()
        .accounts({ escrow: e.escrow, seller: attacker.publicKey })
        .signers([attacker])
        .rpc(),
      "ConstraintHasOne",
      "accept by a stranger"
    );
    check((await readStatus(e)) === "created", "status must be unchanged");
  });

  it("4. blocks funding before the seller accepts", async () => {
    const e = await setupEscrow();
    await waitForStatus(e, "created");
    await mustFail(fund(e), "InvalidStatus", "fund before accept");
  });

  it("5. blocks release while a dispute is active", async () => {
    const e = await setupEscrow();
    await accept(e);
    await fund(e);
    await dispute(e);
    await waitForStatus(e, "disputed");
    await mustFail(release(e), "InvalidStatus", "release during dispute");
  });

  it("6. arbiter refunds the buyer; a stranger cannot resolve", async () => {
    const e = await setupEscrow();
    await accept(e);
    await fund(e);
    await dispute(e);
    await waitForStatus(e, "disputed");

    const stranger = new web3.Keypair();
    await mustFail(
      resolve(e, true, stranger),
      "ConstraintHasOne",
      "resolve by a non-arbiter"
    );

    await resolve(e, false, e.arbiterKp); // false = refund the buyer
    await waitForStatus(e, "resolved");
    const sellerBalance = await balanceOf(e.sellerKp.publicKey);
    check(sellerBalance === 0, "seller must get nothing on a refund");
    await mustFail(
      resolve(e, true, e.arbiterKp),
      "InvalidStatus",
      "resolving twice"
    );
  });

  it("7. blocks a refund before the deadline", async () => {
    const e = await setupEscrow();
    await accept(e);
    await fund(e);
    await waitForStatus(e, "funded");
    await mustFail(
      refundAfterDeadline(e),
      "DeadlineNotReached",
      "refund before deadline"
    );
  });
});