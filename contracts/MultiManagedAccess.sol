// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

abstract contract MultiManagedAccess {
    uint256 public constant MIN_MANAGERS = 3;

    address[] public managers;
    mapping(address => bool) public isManager;

    // round : the current confirmation round
    // - every approved call starts a new round, so old confirmations expire
    uint256 public round;
    uint256 public confirmCount;
    mapping(uint256 => mapping(address => bool)) public confirmed;

    constructor(address[] memory _managers) {
        require(_managers.length >= MIN_MANAGERS, "At least 3 managers required");
        for (uint256 i = 0; i < _managers.length; i++) {
            address manager = _managers[i];
            require(manager != address(0), "Invalid manager");
            require(!isManager[manager], "Duplicate manager");
            managers.push(manager);
            isManager[manager] = true;
        }
    }

    modifier onlyManager() {
        require(isManager[msg.sender], "You are not a manager");
        _;
    }

    modifier onlyAllConfirmed() {
        require(isManager[msg.sender], "You are not a manager");
        require(confirmCount == managers.length, "Not all confirmed yet");
        round++;
        confirmCount = 0;
        _;
    }

    function confirm() external onlyManager {
        require(!confirmed[round][msg.sender], "Already confirmed");
        confirmed[round][msg.sender] = true;
        confirmCount++;
    }
}
