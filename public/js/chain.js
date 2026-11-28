// public/js/chain.js
// Builds and sends transactions to the TrustEscrow program on Solana Devnet.
// The user's wallet (Phantom) signs. We never see a private key.

const STATUS_NAMES = [
  'created', 'accepted', 'funded', 'delivered',
  'released', 'disputed', 'resolved', 'refunded',
];

const Chain = {
  connection() {
    return new solanaWeb3.Connection(solanaWeb3.clusterApiUrl(CONFIG.NETWORK), 'confirmed');
  },

  programId() {
    return new solanaWeb3.PublicKey(CONFIG.PROGRAM_ID);
  },

  // Numbers are sent to the program as 8 bytes, "little-endian".
  u64Bytes(value) {
    const bytes = new Uint8Array(8);
    new DataView(bytes.buffer).setBigUint64(0, BigInt(value), true);
    return bytes;
  },

  i64Bytes(value) {
    const bytes = new Uint8Array(8);
    new DataView(bytes.buffer).setBigInt64(0, BigInt(value), true);
    return bytes;
  },

  // Anchor identifies each function by the first 8 bytes of a hash of its name.
  async discriminator(name) {
    const encoded = new TextEncoder().encode('global:' + name);
    const hash = await crypto.subtle.digest('SHA-256', encoded);
    return new Uint8Array(hash).slice(0, 8);
  },

  concat(parts) {
    const total = parts.reduce((sum, p) => sum + p.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
      out.set(part, offset);
      offset += part.length;
    }
    return out;
  },

  // The escrow lives at an address the program calculates from these seeds.
  // It must match the recipe in the contract and in the tests.
  findEscrowAddress(buyerPublicKey, escrowId) {
    const seeds = [
      new TextEncoder().encode('escrow'),
      buyerPublicKey.toBytes(),
      this.u64Bytes(escrowId),
    ];
    return solanaWeb3.PublicKey.findProgramAddressSync(seeds, this.programId())[0];
  },

  // Reads the escrow back from the blockchain and decodes the status byte.
  async readEscrow(address) {
    const info = await this.connection().getAccountInfo(address, 'confirmed');
    if (!info) return null;
    if (!info.owner.equals(this.programId())) {
      throw new Error('That account is not owned by the TrustEscrow program.');
    }
    const data = info.data;
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    return {
      status: STATUS_NAMES[data[128]] || 'unknown',
      amountLamports: view.getBigUint64(104, true).toString(),
    };
  },

  async createEscrow(escrow) {
    const phantom = getPhantom();
    if (!phantom) throw new Error('Phantom was not found. Install it and refresh the page.');

    let arbiter;
    try {
      arbiter = new solanaWeb3.PublicKey(CONFIG.ARBITER_WALLET);
    } catch {
      throw new Error('ARBITER_WALLET in public/js/config.js is not a valid address.');
    }

    const connected = await phantom.connect();
    const buyer = connected.publicKey;
    if (buyer.toString() !== escrow.buyerWallet) {
      throw new Error('Switch Phantom to the buyer account (the one saved on this agreement), then try again.');
    }

    const seller = new solanaWeb3.PublicKey(escrow.sellerWallet);
    const escrowAddress = this.findEscrowAddress(buyer, escrow.escrowId);
    const deadlineSeconds = Math.floor(new Date(escrow.deadline).getTime() / 1000);

    // The instruction: which function, plus its three numbers.
    const data = this.concat([
      await this.discriminator('create_escrow'),
      this.u64Bytes(escrow.escrowId),
      this.u64Bytes(escrow.amountLamports),
      this.i64Bytes(deadlineSeconds),
    ]);

    // The accounts, in the exact order the contract expects.
    const instruction = new solanaWeb3.TransactionInstruction({
      programId: this.programId(),
      keys: [
        { pubkey: escrowAddress, isSigner: false, isWritable: true },
        { pubkey: buyer, isSigner: true, isWritable: true },
        { pubkey: seller, isSigner: false, isWritable: false },
        { pubkey: arbiter, isSigner: false, isWritable: false },
        { pubkey: solanaWeb3.SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      data: data,
    });

    const connection = this.connection();
    const transaction = new solanaWeb3.Transaction().add(instruction);
    transaction.feePayer = buyer;
    const latest = await connection.getLatestBlockhash('confirmed');
    transaction.recentBlockhash = latest.blockhash;

    // Phantom shows its approval popup here.
    const sent = await phantom.signAndSendTransaction(transaction);
    const signature = sent.signature;

    // Do not report success until Solana confirms it.
    const confirmation = await connection.confirmTransaction(
      {
        signature: signature,
        blockhash: latest.blockhash,
        lastValidBlockHeight: latest.lastValidBlockHeight,
      },
      'confirmed'
    );
    if (confirmation.value.err) {
      throw new Error('The transaction failed on-chain: ' + JSON.stringify(confirmation.value.err));
    }

    // Read the escrow back from the blockchain as a second check.
    const onChain = await this.readEscrow(escrowAddress);
    if (!onChain) throw new Error('The transaction confirmed, but the escrow account was not found.');

    return { signature, address: escrowAddress.toString(), status: onChain.status };
  },
};