-- AlterEnum: an assignment moved so that a part with no candidate gets somebody (docs/spec/kioszto.md)
ALTER TYPE "DispatchReason" ADD VALUE 'SWAP' BEFORE 'PAIRING';
