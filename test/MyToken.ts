import hre from "hardhat";
import { expect } from "chai";
import { MyToken } from "../typechain-types";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { DECIMALS, MINTING_AMOUNT } from "./constant";

describe("My Token", () => {
  let myTokenC: MyToken;
  let signers: HardhatEthersSigner[];

  beforeEach("should deploy", async () => {
    signers = await hre.ethers.getSigners();
    myTokenC = await hre.ethers.deployContract("MyToken", [
      "MyToken",
      "MT",
      DECIMALS,
      MINTING_AMOUNT,
    ]);
  });

  describe("Basic state value check", () => {
    it("should return name", async () => {
      expect(await myTokenC.name()).equal("MyToken");
    });

    it("should return symbol", async () => {
      expect(await myTokenC.symbol()).equal("MT");
    });

    it("should return decimals", async () => {
      expect(await myTokenC.decimals()).equal(DECIMALS);
    });

    it("should return 100 totalSupply", async () => {
      expect(await myTokenC.totalSupply()).equal(MINTING_AMOUNT * 10n ** DECIMALS);
    });
  });

  // 1MT = 1*10^18
  describe("Mint", () => {
    it("should return 1MT balance for signer 0", async () => {
      const signer0 = signers[0];
      expect(await myTokenC.balanceOf(signer0)).equal(
        MINTING_AMOUNT * 10n ** DECIMALS
      );
    });

    // TDD: Test Driven Development
    it("should return or revert when minting infinitly", async () => {
      const hacker = signers[2];
      const mintingAgainAmount = hre.ethers.parseUnits("10000", DECIMALS);
      await expect(
        myTokenC.connect(hacker).mint(mintingAgainAmount, hacker.address)
      ).to.be.revertedWith("You are not authorized to manage this contract");
    });
  });
  
  describe("Transfer", () => {
    it("should have 0.5MT", async () => {
        const signer0 = signers[0];
        const signer1 = signers[1];
        await expect(
            myTokenC.transfer(
                hre.ethers.parseUnits("0.5", DECIMALS),
                signer1.address
            )
        )
        .to.emit(myTokenC, "Transfer")
        .withArgs(
            signer0.address,
            signer1.address,
            hre.ethers.parseUnits("0.5", DECIMALS)
        );
        expect(await myTokenC.balanceOf(signer1.address)).equal(
            hre.ethers.parseUnits("0.5", DECIMALS)
        );
  });

    it("should be reverted with insufficient balance error", async () => {
        const signer1 = signers[1];
        await expect(
        myTokenC.transfer(
            hre.ethers.parseUnits((MINTING_AMOUNT + 1n).toString(), DECIMALS), signer1.address
        )
        ).to.be.revertedWith("insufficient balance");
    });
  });

  describe("TransferFrom", () => {
    it("should emit Approval event", async () => {
        const signer1 = signers[1];
        await expect(
        myTokenC.approve(
            signer1.address,
            hre.ethers.parseUnits("10", DECIMALS)
        )
        )
        .to.emit(myTokenC, "Approval")
        .withArgs(signer1.address, hre.ethers.parseUnits("10", DECIMALS));
    });

    it("should be reverted with insufficient allowance error", async () => {
        const signer0 = signers[0];
        const signer1 = signers[1];
        await expect(
        myTokenC
            .connect(signer1)
            .transferFrom(
            signer0.address,
            signer1.address,
            hre.ethers.parseUnits("1", DECIMALS)
            )
        ).to.be.revertedWith("insufficient allowance");
    });

    //6주차 과제 : approve와 transferFrom으로 1 MT를 전송하고 양쪽 계정의 잔액을 검증한다.
    it("should transfer 1MT from signer0 to signer1 after approval", async () => {
        const signer0 = signers[0];
        const signer1 = signers[1];
        const amount = hre.ethers.parseUnits("1", DECIMALS);

        // signer0이 signer1에게 1 MT 이동 권한 부여
        await myTokenC.connect(signer0).approve(signer1.address, amount);

        // signer1이 signer0의 1 MT를 자신의 주소로 전송
        await myTokenC
            .connect(signer1)
            .transferFrom(signer0.address, signer1.address, amount);

        // signer1: 1 MT
        expect(await myTokenC.balanceOf(signer1.address)).equal(amount);

        // signer0: 최초 100 MT에서 1 MT를 뺀 99 MT
        expect(await myTokenC.balanceOf(signer0.address)).equal(
            MINTING_AMOUNT * 10n ** DECIMALS - amount
        );
    });
  });

  describe("Faucet", () => {
    it("should mint requested amount to the caller", async () => {
      const signer1 = signers[1];
      const amount = hre.ethers.parseUnits("100", DECIMALS);
      await expect(myTokenC.connect(signer1).faucet(amount))
        .to.emit(myTokenC, "Transfer")
        .withArgs(hre.ethers.ZeroAddress, signer1.address, amount);
      expect(await myTokenC.balanceOf(signer1.address)).equal(amount);
      expect(await myTokenC.totalSupply()).equal(
        MINTING_AMOUNT * 10n ** DECIMALS + amount
      );
    });
  });
});