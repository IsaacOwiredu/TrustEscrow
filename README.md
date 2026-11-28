# TrustEscrow
Solana-powered Web3 escrow platform 
TrustEscrow
A Solana-powered decentralized escrow application for safer peer-to-peer transactions.
TrustEscrow is a Hackathon project that aims to help buyers and sellers transact with greater confidence. Instead of sending payment directly to a seller before delivery, a buyer can create an agreement and fund an escrow. The funds are intended to remain locked in a Solana smart contract until the agreed conditions are met.
Project status: Work in progress. The dashboard, Phantom wallet connection, Solana Devnet connection, displayed test SOL balance, and escrow-creation interface are in place. The complete on-chain escrow lifecycle and transaction verification are still being implemented and tested. Do not use this project to hold real funds.
The problem
In peer-to-peer transactions, buyers may pay and never receive the agreed goods or services, while sellers may deliver work and not receive payment. TrustEscrow is being developed to reduce this risk by making payment conditional on an agreed transaction workflow.
Proposed solution
TrustEscrow uses a Solana program (smart contract) to manage escrow funds according to the terms of an agreement. The application is designed to provide a user-friendly interface for connecting a wallet, creating an agreement, and tracking its progress.
Intended transaction workflow
Create an agreement: The buyer enters the transaction details, including the seller, amount, description, and agreed conditions.
Seller accepts: The seller reviews and accepts the agreement.
Fund the escrow: The buyer deposits the agreed test SOL into the escrow account on Solana Devnet.
Deliver the goods or service: The seller fulfils the agreement.
Confirm and release: The buyer confirms satisfactory delivery, allowing the smart contract to release the funds to the seller.
Dispute handling, refunds, and other resolution paths are planned features and should be treated as not yet implemented or verified until completed and tested.
Current implementation status
Component                           Status
Dashboard interface                 Implemented
Phantom wallet integration          Implemented
Solana Devnet connection            Implemented
Test SOL balance display            Implemented
Escrow creation interface and draft Implemented agreement
Backend with Node.js and Express    In development
MongoDB integration                 In development
Anchor/Rust Solana program          Scaffolded; escrow instructions require implementation and testing
On-chain create, deposit, release   Not yet verified as complete and refund flow
End-to-end transaction verification Pending
Public production deployment        Not deployed
This status describes the project at the time this README was prepared and should be updated as features are completed.
Technology stack
Frontend: HTML, CSS, JavaScript
Backend: Node.js and Express
Database: MongoDB with Mongoose
Blockchain: Solana
Smart contracts: Rust with the Anchor framework
Wallet: Phantom
Development network: Solana Devnet
Project structure
The repository may contain the following main directories. The exact structure can change as development continues.
TrustEscrow/
├── public/             # Frontend files and static assets
├── server/             # Node.js / Express backend
│   └── server.js
├── programs/           # Anchor / Rust Solana program
├── tests/              # Program and application tests
├── Anchor.toml         # Anchor project configuration
├── Cargo.toml          # Rust workspace configuration
├── package.json        # Node.js project scripts and dependencies
├── .env                # Local environment variables (never commit)
└── README.md
If the Anchor program is maintained in a separate folder or repository, update this section to show its actual location.
Getting started
Prerequisites
Install or prepare the following tools:
Node.js and npm
MongoDB database (local or MongoDB Atlas)
Rust and Cargo
Solana CLI
Anchor CLI
Phantom browser wallet
The versions used should be compatible with the project's installed dependencies and Anchor configuration.
1. Clone the repository
git clone https://github.com/YOUR-GITHUB-USERNAME/YOUR-REPOSITORY-NAME.git
cd YOUR-REPOSITORY-NAME
Replace the URL with the actual GitHub repository URL.
2. Install backend dependencies
From the directory containing the backend package.json, run:
npm install
3. Configure environment variables
Create a local .env file in the backend directory and add the variables required by the application. For example:
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=replace_with_a_long_random_secret
Use the variable names expected by the actual application code. These names are examples and may need to be adjusted.
Security: Never commit .env, database passwords, wallet seed phrases, private keys, JWT secrets, or other credentials to GitHub. Keep .env in .gitignore.
4. Start the backend
From the backend directory, run the start command defined in its package.json. If the project uses the standard start script:
npm start
The local server address and port depend on the application's configuration.
5. Build and deploy the Solana program
Open the Anchor program directory and use the commands supported by the project's Anchor setup:
anchor build
anchor test
Deploy to Solana Devnet only when the program is ready and the configured wallet has Devnet SOL:
anchor deploy
If using Solana Playground, build and deploy through the Playground interface instead. Confirm the program ID in the program source and Anchor configuration matches the deployed program. A successful build or deployment alone does not mean the escrow instructions are complete.
6. Run the application
Serve the frontend using the project's configured development setup, then open it in a browser with the Phantom wallet extension installed. Connect Phantom and switch the wallet to Devnet for development testing.
The exact frontend command depends on the scripts and files included in the repository.
Testing
Testing should be performed on Solana Devnet with test SOL only.
Before considering the escrow flow complete, verify each stage:
[ ]
A buyer can create an agreement with valid details.
[ ]
The intended seller can review and accept the agreement.
[ ]
The buyer can fund the correct escrow account.
[ ]
Funds are held by the program and cannot be withdrawn by an unauthorized party.
[ ]
The seller can mark delivery where the design permits.
[ ]
The buyer can confirm delivery.
[ ]
Funds are released to the correct seller only when the agreed conditions are satisfied.
[ ]
Invalid actions and unauthorized wallet attempts are rejected.
[ ]
Transaction signatures and on-chain account states can be independently checked on a Solana Devnet explorer.
[ ]
Refund and dispute paths are tested once implemented.
Do not describe a workflow stage as working until it has been tested successfully.
Security considerations
This is a development and Hackathon project, not a production-ready financial service.
Use Devnet and test SOL while developing.
Never share or commit wallet seed phrases or private keys.
Validate transaction details and account ownership in the on-chain program; do not rely only on frontend checks.
Test authorization, invalid inputs, unexpected states, and failure cases before any production use.
A smart contract audit and additional security review would be required before handling real funds.
Roadmap
[ ]
Complete the Anchor escrow account structure and instructions.
[ ]
Implement and test agreement creation and seller acceptance.
[ ]
Implement secure escrow funding.
[ ]
Implement delivery confirmation and conditional release.
[ ]
Implement refund and dispute-resolution logic.
[ ]
Connect the frontend transaction flow to the deployed program.
[ ]
Store and display transaction signatures and agreement status.
[ ]
Add comprehensive program and application tests.
[ ]
Deploy a public demo and update this README with its URL.
Demo
Live application: Not publicly deployed yet.
GitHub repository: Add the repository URL here.
Demo video: Add a link here when available.
Contributing
This project is currently being developed for a Hackathon. Suggestions, bug reports, and contributions are welcome. For substantial changes, create a branch and submit a pull request describing the change and how it was tested.
Disclaimer
TrustEscrow is an educational and Hackathon project. It is provided for demonstration and testing purposes only. It has not been represented as audited or production-ready. Do not deposit real assets or use it for real-world financial transactions.
Author
Isaac Okyere Owiredu
Information Technology Student --- Ghana Communication Technology University (GCTU)
Hackathon Project: TrustEscrow
