use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};

// Playground replaces this address with your real one when you build.
declare_id!("3qf8eDzfRMDUtmV3y6XMhUhefkJw3qVvkQrmuKpwiVcy");

#[program]
pub mod trustescrow {
    use super::*;

    // BUYER: opens a new escrow agreement (no money moves yet).
    pub fn create_escrow(
        ctx: Context<CreateEscrow>,
        escrow_id: u64,
        amount: u64,
        deadline: i64,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(amount > 0, EscrowError::InvalidAmount);
        require!(deadline > now, EscrowError::InvalidDeadline);

        let buyer = ctx.accounts.buyer.key();
        let seller = ctx.accounts.seller.key();
        let arbiter = ctx.accounts.arbiter.key();
        require!(buyer != seller, EscrowError::SameParty);
        require!(arbiter != buyer && arbiter != seller, EscrowError::SameParty);

        let escrow = &mut ctx.accounts.escrow;
        escrow.buyer = buyer;
        escrow.seller = seller;
        escrow.arbiter = arbiter;
        escrow.amount = amount;
        escrow.deadline = deadline;
        escrow.escrow_id = escrow_id;
        escrow.status = EscrowStatus::Created;
        escrow.bump = ctx.bumps.escrow;
        Ok(())
    }

    // SELLER: agrees to the terms.
    pub fn accept(ctx: Context<Accept>) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;
        require!(escrow.status == EscrowStatus::Created, EscrowError::InvalidStatus);
        escrow.status = EscrowStatus::Accepted;
        Ok(())
    }

    // BUYER: locks the SOL inside the escrow account.
    pub fn fund(ctx: Context<Fund>) -> Result<()> {
        require!(
            ctx.accounts.escrow.status == EscrowStatus::Accepted,
            EscrowError::InvalidStatus
        );
        let amount = ctx.accounts.escrow.amount;

        let cpi_ctx = CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            Transfer {
                from: ctx.accounts.buyer.to_account_info(),
                to: ctx.accounts.escrow.to_account_info(),
            },
        );
        transfer(cpi_ctx, amount)?;

        ctx.accounts.escrow.status = EscrowStatus::Funded;
        Ok(())
    }

    // SELLER: says the work or product has been delivered.
    pub fn mark_delivered(ctx: Context<MarkDelivered>) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;
        require!(escrow.status == EscrowStatus::Funded, EscrowError::InvalidStatus);
        escrow.status = EscrowStatus::Delivered;
        Ok(())
    }

    // BUYER: confirms receipt, and the money goes to the seller.
    pub fn confirm_and_release(ctx: Context<ConfirmAndRelease>) -> Result<()> {
        require!(
            ctx.accounts.escrow.status == EscrowStatus::Delivered,
            EscrowError::InvalidStatus
        );
        let amount = ctx.accounts.escrow.amount;
        // Change the status BEFORE paying, so it can never be paid twice.
        ctx.accounts.escrow.status = EscrowStatus::Released;
        pay_out(&ctx.accounts.escrow, &ctx.accounts.seller.to_account_info(), amount)
    }

    // BUYER or SELLER: freezes the escrow. Normal release is blocked.
    pub fn raise_dispute(ctx: Context<RaiseDispute>) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;
        let signer = ctx.accounts.signer.key();
        require!(
            signer == escrow.buyer || signer == escrow.seller,
            EscrowError::NotAParty
        );
        require!(
            escrow.status == EscrowStatus::Funded || escrow.status == EscrowStatus::Delivered,
            EscrowError::InvalidStatus
        );
        escrow.status = EscrowStatus::Disputed;
        Ok(())
    }

    // ARBITER: settles a dispute by paying the seller or refunding the buyer.
    pub fn resolve_dispute(ctx: Context<ResolveDispute>, release_to_seller: bool) -> Result<()> {
        require!(
            ctx.accounts.escrow.status == EscrowStatus::Disputed,
            EscrowError::InvalidStatus
        );
        let amount = ctx.accounts.escrow.amount;
        ctx.accounts.escrow.status = EscrowStatus::Resolved;

        if release_to_seller {
            pay_out(&ctx.accounts.escrow, &ctx.accounts.seller.to_account_info(), amount)
        } else {
            pay_out(&ctx.accounts.escrow, &ctx.accounts.buyer.to_account_info(), amount)
        }
    }

    // BUYER: gets the money back if the deadline passed and nothing was delivered.
    pub fn refund_after_deadline(ctx: Context<RefundAfterDeadline>) -> Result<()> {
        require!(
            ctx.accounts.escrow.status == EscrowStatus::Funded,
            EscrowError::InvalidStatus
        );
        let now = Clock::get()?.unix_timestamp;
        require!(now > ctx.accounts.escrow.deadline, EscrowError::DeadlineNotReached);

        let amount = ctx.accounts.escrow.amount;
        ctx.accounts.escrow.status = EscrowStatus::Refunded;
        pay_out(&ctx.accounts.escrow, &ctx.accounts.buyer.to_account_info(), amount)
    }
}

// Moves SOL out of the escrow account, keeping its rent-exempt minimum.
fn pay_out<'info>(
    escrow: &Account<'info, Escrow>,
    to: &AccountInfo<'info>,
    amount: u64,
) -> Result<()> {
    let from = escrow.to_account_info();
    let min_rent = Rent::get()?.minimum_balance(Escrow::SPACE);

    let from_after = from
        .lamports()
        .checked_sub(amount)
        .ok_or(EscrowError::MathError)?;
    require!(from_after >= min_rent, EscrowError::EscrowUnderfunded);
    let to_after = to
        .lamports()
        .checked_add(amount)
        .ok_or(EscrowError::MathError)?;

    **from.try_borrow_mut_lamports()? = from_after;
    **to.try_borrow_mut_lamports()? = to_after;
    Ok(())
}

// ---------- Data stored on-chain ----------

#[account]
pub struct Escrow {
    pub buyer: Pubkey,
    pub seller: Pubkey,
    pub arbiter: Pubkey,
    pub amount: u64,
    pub deadline: i64,
    pub escrow_id: u64,
    pub status: EscrowStatus,
    pub bump: u8,
}

impl Escrow {
    // 8 (Anchor header) + 3 keys + amount + deadline + id + status + bump
    pub const SPACE: usize = 8 + 32 * 3 + 8 + 8 + 8 + 1 + 1;
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
pub enum EscrowStatus {
    Created,
    Accepted,
    Funded,
    Delivered,
    Released,
    Disputed,
    Resolved,
    Refunded,
}

// ---------- Who must be present for each action ----------

#[derive(Accounts)]
#[instruction(escrow_id: u64)]
pub struct CreateEscrow<'info> {
    #[account(
        init,
        payer = buyer,
        space = Escrow::SPACE,
        seeds = [b"escrow", buyer.key().as_ref(), &escrow_id.to_le_bytes()],
        bump
    )]
    pub escrow: Account<'info, Escrow>,
    #[account(mut)]
    pub buyer: Signer<'info>,
    /// CHECK: only the address is stored; it never signs here.
    pub seller: UncheckedAccount<'info>,
    /// CHECK: only the address is stored; it never signs here.
    pub arbiter: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Accept<'info> {
    #[account(mut, has_one = seller)]
    pub escrow: Account<'info, Escrow>,
    pub seller: Signer<'info>,
}

#[derive(Accounts)]
pub struct Fund<'info> {
    #[account(mut, has_one = buyer)]
    pub escrow: Account<'info, Escrow>,
    #[account(mut)]
    pub buyer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct MarkDelivered<'info> {
    #[account(mut, has_one = seller)]
    pub escrow: Account<'info, Escrow>,
    pub seller: Signer<'info>,
}

#[derive(Accounts)]
pub struct ConfirmAndRelease<'info> {
    #[account(mut, has_one = buyer, has_one = seller)]
    pub escrow: Account<'info, Escrow>,
    pub buyer: Signer<'info>,
    #[account(mut)]
    pub seller: SystemAccount<'info>,
}

#[derive(Accounts)]
pub struct RaiseDispute<'info> {
    #[account(mut)]
    pub escrow: Account<'info, Escrow>,
    pub signer: Signer<'info>,
}

#[derive(Accounts)]
pub struct ResolveDispute<'info> {
    #[account(mut, has_one = arbiter, has_one = buyer, has_one = seller)]
    pub escrow: Account<'info, Escrow>,
    pub arbiter: Signer<'info>,
    #[account(mut)]
    pub buyer: SystemAccount<'info>,
    #[account(mut)]
    pub seller: SystemAccount<'info>,
}

#[derive(Accounts)]
pub struct RefundAfterDeadline<'info> {
    #[account(mut, has_one = buyer)]
    pub escrow: Account<'info, Escrow>,
    #[account(mut)]
    pub buyer: Signer<'info>,
}

// ---------- Error messages ----------

#[error_code]
pub enum EscrowError {
    #[msg("Amount must be greater than zero")]
    InvalidAmount,
    #[msg("Deadline must be in the future")]
    InvalidDeadline,
    #[msg("This action is not allowed in the current escrow status")]
    InvalidStatus,
    #[msg("Buyer, seller and arbiter must be different wallets")]
    SameParty,
    #[msg("Only the buyer or seller can do this")]
    NotAParty,
    #[msg("The deadline has not passed yet")]
    DeadlineNotReached,
    #[msg("Arithmetic error")]
    MathError,
    #[msg("Escrow does not hold enough funds")]
    EscrowUnderfunded,
}