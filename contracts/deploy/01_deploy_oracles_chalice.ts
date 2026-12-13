import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const deployOraclesChalice: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy, log } = hre.deployments;

  const deployed = await deploy("OraclesChalice", {
    from: deployer,
    log: true,
  });

  log(`OraclesChalice deployed at ${deployed.address} on ${hre.network.name}`);
};

export default deployOraclesChalice;
deployOraclesChalice.id = "deploy_oracles_chalice";
deployOraclesChalice.tags = ["OraclesChalice"];
