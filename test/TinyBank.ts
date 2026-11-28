import hre from "hardhat";
import { expect } from "chai";
import { DECIMALS, MINTING_AMOUNT } from "./constant";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { MyToken, TinyBank } from "../typechain-types";

describe("TinyBank", () => {
    let signers: HardhatEthersSigner[];
    let myTokenC: MyToken;
    let tinyBankC: TinyBank;
    beforeEach(async () => {
        signers = await hre.ethers.getSigners();
        myTokenC = await hre.ethers.deployContract("MyToken", [
            "MyToken",
            "MT",
            DECIMALS,
            MINTING_AMOUNT,
        ]);
        tinyBankC = await hre.ethers.deployContract("TinyBank", [
            await myTokenC.getAddress(),
        ]);
        await myTokenC.setManager(await tinyBankC.getAddress());
    });

    describe("Initialized state check", () => {
        it("should return totalStaked 0", async () => {
            expect(await tinyBankC.totalStaked()).equal(0);
        });
        it("should return staked 0 amount of signer0", async () => {
            const signer0 = signers[0];
            expect(await tinyBankC.staked(signer0.address)).equal(0);
        });
    });

    describe("Staking", () => {
        it("should return staked amount", async () => {
            const signer0 = signers[0];
            const stakingAmount = hre.ethers.parseUnits("50", DECIMALS);
            await myTokenC.approve(await tinyBankC.getAddress(), stakingAmount);
            await tinyBankC.stake(stakingAmount);
            expect(await tinyBankC.staked(signer0.address)).equal(stakingAmount);
            expect(await tinyBankC.totalStaked()).equal(stakingAmount);
            expect(await myTokenC.balanceOf(tinyBankC)).equal(
                await tinyBankC.totalStaked()
            );
        });
    });

    describe("Withdraw", () => {
        it("should return 0 staked after withdrawing total token", async () => {
            const signer0 = signers[0];
            const stakingAmount = hre.ethers.parseUnits("50", DECIMALS);
            await myTokenC.approve(await tinyBankC.getAddress(), stakingAmount);
            await tinyBankC.stake(stakingAmount);
            await tinyBankC.withdraw(stakingAmount);
            expect(await tinyBankC.staked(signer0.address)).equal(0);
        });
    });

    describe("reward", () => {
        it("should reward 1MT every blocks", async () => {
            const signer0 = signers[0];
            const stakingAmount = hre.ethers.parseUnits("50", DECIMALS);
            await myTokenC.approve(await tinyBankC.getAddress(), stakingAmount);
            await tinyBankC.stake(stakingAmount);

            const BLOCKS = 5n;
            const transferAmount = hre.ethers.parseUnits("1", DECIMALS);
            for (var i = 0; i < BLOCKS; i++) {
                await myTokenC.transfer(transferAmount, signer0.address);
            }

            await tinyBankC.withdraw(stakingAmount);
            expect(await myTokenC.balanceOf(signer0.address)).equal(
                hre.ethers.parseUnits((BLOCKS + MINTING_AMOUNT + 1n).toString())
            );
        });

        it("Should revert when changing rewardPerBlock by hacker", async () => {
            const hacker = signers[3];
            const rewardToChange = hre.ethers.parseUnits("10000", DECIMALS);
            await expect(
                tinyBankC.connect(hacker).setRewardPerBlock(rewardToChange)
            ).to.be.revertedWith("You are not authorized to manage this contract");
        });
    });

    describe("currentReward", () => {
        it("should return 0 for an address without stake", async () => {
            expect(await tinyBankC.currentReward(signers[1].address)).equal(0);
        });

        it("should return the reward accumulated so far", async () => {
            const signer0 = signers[0];
            const stakingAmount = hre.ethers.parseUnits("50", DECIMALS);
            await myTokenC.approve(await tinyBankC.getAddress(), stakingAmount);
            await tinyBankC.stake(stakingAmount);

            const BLOCKS = 5n;
            const transferAmount = hre.ethers.parseUnits("1", DECIMALS);
            for (let i = 0; i < BLOCKS; i++) {
                await myTokenC.transfer(transferAmount, signer0.address);
            }

            // 1 MT/block * 5 blocks, signer0 has 100% of totalStaked
            expect(await tinyBankC.currentReward(signer0.address)).equal(
                hre.ethers.parseUnits(BLOCKS.toString(), DECIMALS)
            );
        });

        it("should split the reward by staked share", async () => {
            const signer0 = signers[0];
            const signer1 = signers[1];
            const amount0 = hre.ethers.parseUnits("30", DECIMALS);
            const amount1 = hre.ethers.parseUnits("10", DECIMALS);
            await myTokenC.transfer(amount1, signer1.address);

            await myTokenC.approve(await tinyBankC.getAddress(), amount0);
            await tinyBankC.stake(amount0);
            await myTokenC.connect(signer1).approve(await tinyBankC.getAddress(), amount1);
            await tinyBankC.connect(signer1).stake(amount1);

            // mine 1 block
            await myTokenC.transfer(1n, signer0.address);

            // signer1 : 1 block * 1 MT * 10 / 40
            const rewardPerBlock = await tinyBankC.rewardPerBlock();
            expect(await tinyBankC.currentReward(signer1.address)).equal(
                (rewardPerBlock * amount1) / (amount0 + amount1)
            );
        });
    });
});
