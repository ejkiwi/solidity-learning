import hre from "hardhat";
import { expect } from "chai";
import { DECIMALS, MINTING_AMOUNT } from "./constant";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { MyToken, TinyBank } from "../typechain-types";

describe("TinyBank", () => {
    let signers: HardhatEthersSigner[];
    let myTokenC: MyToken;
    let tinyBankC: TinyBank;
    let managers: HardhatEthersSigner[];
    beforeEach(async () => {
        signers = await hre.ethers.getSigners();
        myTokenC = await hre.ethers.deployContract("MyToken", [
            "MyToken",
            "MT",
            DECIMALS,
            MINTING_AMOUNT,
        ]);
        managers = [signers[0], signers[1], signers[2]];
        tinyBankC = await hre.ethers.deployContract("TinyBank", [
            await myTokenC.getAddress(),
            managers.map((manager) => manager.address),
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
            ).to.be.revertedWith("You are not a manager");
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

    describe("Multi Manager", () => {
        const rewardToChange = hre.ethers.parseUnits("10", DECIMALS);

        const confirmAll = async () => {
            for (const manager of managers) {
                await tinyBankC.connect(manager).confirm();
            }
        };

        describe("Manager registration", () => {
            it("should register 3 managers", async () => {
                for (const manager of managers) {
                    expect(await tinyBankC.isManager(manager.address)).equal(true);
                }
                expect(await tinyBankC.isManager(signers[3].address)).equal(false);
            });

            it("should revert with less than 3 managers", async () => {
                await expect(
                    hre.ethers.deployContract("TinyBank", [
                        await myTokenC.getAddress(),
                        [signers[0].address, signers[1].address],
                    ])
                ).to.be.revertedWith("At least 3 managers required");
            });

            it("should revert with duplicate managers", async () => {
                await expect(
                    hre.ethers.deployContract("TinyBank", [
                        await myTokenC.getAddress(),
                        [signers[0].address, signers[1].address, signers[1].address],
                    ])
                ).to.be.revertedWith("Duplicate manager");
            });

            it("should revert with zero address manager", async () => {
                await expect(
                    hre.ethers.deployContract("TinyBank", [
                        await myTokenC.getAddress(),
                        [signers[0].address, signers[1].address, hre.ethers.ZeroAddress],
                    ])
                ).to.be.revertedWith("Invalid manager");
            });
        });

        describe("confirm", () => {
            it("should revert when confirmed by non-manager", async () => {
                await expect(tinyBankC.connect(signers[3]).confirm()).to.be.revertedWith(
                    "You are not a manager"
                );
            });

            it("should revert when a manager confirms twice", async () => {
                await tinyBankC.connect(managers[0]).confirm();
                await expect(tinyBankC.connect(managers[0]).confirm()).to.be.revertedWith(
                    "Already confirmed"
                );
            });
        });

        describe("setRewardPerBlock", () => {
            it("should revert for non-manager even after all confirmed", async () => {
                await confirmAll();
                await expect(
                    tinyBankC.connect(signers[3]).setRewardPerBlock(rewardToChange)
                ).to.be.revertedWith("You are not a manager");
            });

            it("should revert when not all managers confirmed", async () => {
                await tinyBankC.connect(managers[0]).confirm();
                await tinyBankC.connect(managers[1]).confirm();
                await expect(
                    tinyBankC.connect(managers[0]).setRewardPerBlock(rewardToChange)
                ).to.be.revertedWith("Not all confirmed yet");
            });

            it("should change rewardPerBlock after all managers confirmed", async () => {
                await confirmAll();
                await tinyBankC.connect(managers[0]).setRewardPerBlock(rewardToChange);
                expect(await tinyBankC.rewardPerBlock()).equal(rewardToChange);
            });

            it("should require new confirmations for the next change", async () => {
                await confirmAll();
                await tinyBankC.connect(managers[0]).setRewardPerBlock(rewardToChange);
                await expect(
                    tinyBankC.connect(managers[0]).setRewardPerBlock(rewardToChange)
                ).to.be.revertedWith("Not all confirmed yet");

                await confirmAll();
                await tinyBankC.connect(managers[1]).setRewardPerBlock(0);
                expect(await tinyBankC.rewardPerBlock()).equal(0);
            });
        });
    });
});
