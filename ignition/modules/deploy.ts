import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// TinyBank needs 3 managers (MultiManagedAccess)
// - local : signer0, signer1, signer2
// - kairos : manager0 = deployer, manager1/manager2 from parameters file
//   npx hardhat ignition deploy ./ignition/modules/deploy.ts --network kairos --parameters ./ignition/parameters.json
export default buildModule("MyTokenDeploy", (m) => {
  const managers = [
    m.getParameter("manager0", m.getAccount(0)),
    m.getParameter("manager1", m.getAccount(1)),
    m.getParameter("manager2", m.getAccount(2)),
  ];
  const myTokenC = m.contract("MyToken", ["MyToken", "MT", 18, 100]);
  const tinyBankC = m.contract("TinyBank", [myTokenC, managers]);
  m.call(myTokenC, "setManager", [tinyBankC]);
  return { myTokenC, tinyBankC };
});
