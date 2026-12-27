import {environment} from '../../../environments/environment';
import {useDeploymentDomain} from '../../resource-address';

export class AppConfig {
  apiUrl: string = '';
  workspaceUrl: string = '';
  designerUrl: string = '';

  init(appConfig: AppConfig) {
    const domain = environment.cedarDomain;
    this.apiUrl = appConfig.apiUrl.replace('{{cedarDomain}}', domain);
    this.workspaceUrl = appConfig.workspaceUrl.replace('{{cedarDomain}}', domain);
    this.designerUrl = appConfig.designerUrl.replace('{{cedarDomain}}', domain);
    // Identities are minted on repo.<domain>, and only those are addressed in the compact form.
    useDeploymentDomain(domain);
  }
}
