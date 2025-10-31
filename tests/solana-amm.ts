import * as anchor from "@coral-xyz/anchor";
import { Program, BN } from "@coral-xyz/anchor";
import { SolanaAmm } from "../target/types/solana_amm";
import {
  createMint,
  createAccount,
  mintTo,
  getAccount,
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { PublicKey, Keypair, SystemProgram } from "@solana/web3.js";
import { assert } from "chai";

describe("solana-amm", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.solanaAmm as Program<SolanaAmm>;
  const connection = provider.connection;
  const wallet = provider.wallet as anchor.Wallet;

  // Test accounts
  let mintX: PublicKey;
  let mintY: PublicKey;
  let userXAccount: PublicKey;
  let userYAccount: PublicKey;
  let userLpAccount: PublicKey;

  // PDAs
  let config: PublicKey;
  let mintLp: PublicKey;
  let vaultX: PublicKey;
  let vaultY: PublicKey;

  // Test parameters
  const seed = new BN(Math.floor(Math.random() * 1000000));
  const fee = 300; // 3% fee (300 basis points)
  const initialLiquidity = new BN(1000000); // 1 million tokens

  before(async () => {
    // Create token mints for X and Y
    mintX = await createMint(
      connection,
      wallet.payer,
      wallet.publicKey,
      null,
      6 // 6 decimals
    );

    mintY = await createMint(
      connection,
      wallet.payer,
      wallet.publicKey,
      null,
      6
    );

    // Create user token accounts
    userXAccount = await createAccount(
      connection,
      wallet.payer,
      mintX,
      wallet.publicKey
    );

    userYAccount = await createAccount(
      connection,
      wallet.payer,
      mintY,
      wallet.publicKey
    );

    // Mint tokens to user
    await mintTo(
      connection,
      wallet.payer,
      mintX,
      userXAccount,
      wallet.publicKey,
      10000000 // 10 million tokens
    );

    await mintTo(
      connection,
      wallet.payer,
      mintY,
      userYAccount,
      wallet.publicKey,
      10000000
    );

    // Derive PDAs
    [config] = PublicKey.findProgramAddressSync(
      [Buffer.from("config"), seed.toArrayLike(Buffer, "le", 8)],
      program.programId
    );

    [mintLp] = PublicKey.findProgramAddressSync(
      [Buffer.from("lp"), config.toBuffer()],
      program.programId
    );

    // Derive vault addresses (ATAs)
    vaultX = await anchor.utils.token.associatedAddress({
      mint: mintX,
      owner: config,
    });

    vaultY = await anchor.utils.token.associatedAddress({
      mint: mintY,
      owner: config,
    });

    userLpAccount = await anchor.utils.token.associatedAddress({
      mint: mintLp,
      owner: wallet.publicKey,
    });

    console.log("Mint X:", mintX.toString());
    console.log("Mint Y:", mintY.toString());
    console.log("Config PDA:", config.toString());
    console.log("LP Mint:", mintLp.toString());
  });

  it("Initializes the AMM pool", async () => {
    const tx = await program.methods
      .initialize(seed, fee, null)
      .accounts({
        initializer: wallet.publicKey,
        mintX: mintX,
        mintY: mintY,
        mintLp: mintLp,
        vaultX: vaultX,
        vaultY: vaultY,
        config: config,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log("Initialize transaction signature", tx);

    // Verify config account
    const configAccount = await program.account.config.fetch(config);
    assert.equal(configAccount.seed.toString(), seed.toString());
    assert.equal(configAccount.fee, fee);
    assert.equal(configAccount.mintX.toString(), mintX.toString());
    assert.equal(configAccount.mintY.toString(), mintY.toString());
    assert.equal(configAccount.locked, false);
  });

  it("Deposits initial liquidity", async () => {
    const depositAmount = initialLiquidity;
    const maxX = new BN(1000000);
    const maxY = new BN(1000000);

    const tx = await program.methods
      .deposit(depositAmount, maxX, maxY)
      .accounts({
        user: wallet.publicKey,
        mintX: mintX,
        mintY: mintY,
        config: config,
        mintLp: mintLp,
        vaultX: vaultX,
        vaultY: vaultY,
        userX: userXAccount,
        userY: userYAccount,
        userLp: userLpAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      })
      .rpc();

    console.log("Deposit transaction signature", tx);

    // Verify vault balances
    const vaultXAccount = await getAccount(connection, vaultX);
    const vaultYAccount = await getAccount(connection, vaultY);

    assert.equal(vaultXAccount.amount.toString(), maxX.toString());
    assert.equal(vaultYAccount.amount.toString(), maxY.toString());

    // Verify user LP tokens
    const userLpAccountInfo = await getAccount(connection, userLpAccount);
    assert.equal(userLpAccountInfo.amount.toString(), depositAmount.toString());
  });

  it("Deposits additional liquidity proportionally", async () => {
    const lpAmount = new BN(500000);
    const maxX = new BN(600000);
    const maxY = new BN(600000);

    const vaultXBefore = await getAccount(connection, vaultX);
    const vaultYBefore = await getAccount(connection, vaultY);
    const userLpBefore = await getAccount(connection, userLpAccount);

    const tx = await program.methods
      .deposit(lpAmount, maxX, maxY)
      .accounts({
        user: wallet.publicKey,
        mintX: mintX,
        mintY: mintY,
        config: config,
        mintLp: mintLp,
        vaultX: vaultX,
        vaultY: vaultY,
        userX: userXAccount,
        userY: userYAccount,
        userLp: userLpAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      })
      .rpc();

    console.log("Second deposit transaction signature", tx);

    // Verify proportional deposits
    const vaultXAfter = await getAccount(connection, vaultX);
    const vaultYAfter = await getAccount(connection, vaultY);
    const userLpAfter = await getAccount(connection, userLpAccount);

    assert(vaultXAfter.amount > vaultXBefore.amount);
    assert(vaultYAfter.amount > vaultYBefore.amount);
    assert(userLpAfter.amount > userLpBefore.amount);
  });

  it("Swaps token X for token Y", async () => {
    const amountIn = new BN(10000);
    const minAmountOut = new BN(9000); // Allow some slippage

    const userXBefore = await getAccount(connection, userXAccount);
    const userYBefore = await getAccount(connection, userYAccount);
    const vaultXBefore = await getAccount(connection, vaultX);
    const vaultYBefore = await getAccount(connection, vaultY);

    const tx = await program.methods
      .swap(true, amountIn, minAmountOut)
      .accounts({
        user: wallet.publicKey,
        mintX: mintX,
        mintY: mintY,
        config: config,
        vaultX: vaultX,
        vaultY: vaultY,
        userX: userXAccount,
        userY: userYAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log("Swap X->Y transaction signature", tx);

    const userXAfter = await getAccount(connection, userXAccount);
    const userYAfter = await getAccount(connection, userYAccount);
    const vaultXAfter = await getAccount(connection, vaultX);
    const vaultYAfter = await getAccount(connection, vaultY);

    // Verify swap happened
    assert(userXAfter.amount < userXBefore.amount, "User X should decrease");
    assert(userYAfter.amount > userYBefore.amount, "User Y should increase");
    assert(vaultXAfter.amount > vaultXBefore.amount, "Vault X should increase");
    assert(vaultYAfter.amount < vaultYBefore.amount, "Vault Y should decrease");

    console.log("User X change:", userXBefore.amount - userXAfter.amount);
    console.log("User Y change:", userYAfter.amount - userYBefore.amount);
  });

  it("Swaps token Y for token X", async () => {
    const amountIn = new BN(10000);
    const minAmountOut = new BN(9000);

    const userXBefore = await getAccount(connection, userXAccount);
    const userYBefore = await getAccount(connection, userYAccount);

    const tx = await program.methods
      .swap(false, amountIn, minAmountOut)
      .accounts({
        user: wallet.publicKey,
        mintX: mintX,
        mintY: mintY,
        config: config,
        vaultX: vaultX,
        vaultY: vaultY,
        userX: userXAccount,
        userY: userYAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log("Swap Y->X transaction signature", tx);

    const userXAfter = await getAccount(connection, userXAccount);
    const userYAfter = await getAccount(connection, userYAccount);

    assert(userYAfter.amount < userYBefore.amount, "User Y should decrease");
    assert(userXAfter.amount > userXBefore.amount, "User X should increase");

    console.log("User Y change:", userYBefore.amount - userYAfter.amount);
    console.log("User X change:", userXAfter.amount - userXBefore.amount);
  });

  it("Withdraws liquidity", async () => {
    const userLpBefore = await getAccount(connection, userLpAccount);
    const withdrawAmount = new BN(500000);
    const minX = new BN(100000);
    const minY = new BN(100000);

    const userXBefore = await getAccount(connection, userXAccount);
    const userYBefore = await getAccount(connection, userYAccount);

    const tx = await program.methods
      .withdraw(withdrawAmount, minX, minY)
      .accounts({
        user: wallet.publicKey,
        mintX: mintX,
        mintY: mintY,
        config: config,
        mintLp: mintLp,
        vaultX: vaultX,
        vaultY: vaultY,
        userX: userXAccount,
        userY: userYAccount,
        userLp: userLpAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      })
      .rpc();

    console.log("Withdraw transaction signature", tx);

    const userLpAfter = await getAccount(connection, userLpAccount);
    const userXAfter = await getAccount(connection, userXAccount);
    const userYAfter = await getAccount(connection, userYAccount);

    // Verify LP tokens were burned
    assert(
      userLpAfter.amount < userLpBefore.amount,
      "LP tokens should be burned"
    );

    // Verify user received tokens back
    assert(userXAfter.amount > userXBefore.amount, "User should receive X tokens");
    assert(userYAfter.amount > userYBefore.amount, "User should receive Y tokens");

    console.log("LP burned:", userLpBefore.amount - userLpAfter.amount);
    console.log("X received:", userXAfter.amount - userXBefore.amount);
    console.log("Y received:", userYAfter.amount - userYBefore.amount);
  });

  it("Fails to swap with insufficient output (slippage protection)", async () => {
    const amountIn = new BN(10000);
    const minAmountOut = new BN(99999999); // Unrealistically high expectation

    try {
      await program.methods
        .swap(true, amountIn, minAmountOut)
        .accounts({
          user: wallet.publicKey,
          mintX: mintX,
          mintY: mintY,
          config: config,
          vaultX: vaultX,
          vaultY: vaultY,
          userX: userXAccount,
          userY: userYAccount,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      assert.fail("Should have failed due to slippage");
    } catch (err) {
      assert.include(err.toString(), "SlippageExceeded");
      console.log("Slippage protection working correctly");
    }
  });
});
