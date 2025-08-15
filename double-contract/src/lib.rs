use borsh::{BorshDeserialize, BorshSerialize};
use solana_program::{
    account_info::{AccountInfo, next_account_info},
    entrypoint,
    entrypoint::ProgramResult,
    pubkey::Pubkey,
};

// Program entry point - all Solana programs start here
entrypoint!(process_instruction);

// Data structure stored in the account - must match TypeScript schema
#[derive(BorshDeserialize, BorshSerialize)]
struct OnChainData {
    count: u32, // 32-bit unsigned integer counter
}

/// Main program logic: doubles the counter value
/// If counter is 0 (uninitialized), sets it to 1
/// Otherwise, multiplies current value by 2
fn process_instruction(
    _program_id: &Pubkey,     // Our program's address (not used)
    accounts: &[AccountInfo], // Accounts passed to the program [data_account]
    _instruction_data: &[u8], // Additional data (not used)
) -> ProgramResult {
    // Get the first account which stores our counter data
    let mut iter = accounts.iter();
    let data_account = next_account_info(&mut iter)?;

    // Deserialize current counter value from account data
    let mut counter = OnChainData::try_from_slice(&data_account.data.borrow_mut())?;

    // Counter logic: first call sets to 1, subsequent calls double the value
    if counter.count == 0 {
        counter.count = 1; // Initialize: 0 -> 1
    } else {
        counter.count = counter.count * 2; // Double: 1->2, 2->4, 4->8, etc.
    }

    // Serialize updated counter back to account data
    counter.serialize(&mut *data_account.data.borrow_mut())?;

    Ok(()) // Return success
}
