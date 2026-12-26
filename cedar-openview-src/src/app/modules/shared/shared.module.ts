import {CedarIconDirective} from './directives/cedar-icon.directive';
import {NgModule} from '@angular/core';
import {CommonModule} from '@angular/common';
import {TranslatePipe} from '@ngx-translate/core';
import {SpinnerComponent} from './components/spinner/spinner.component';
import {DashboardComponent} from './pages/dashboard/dashboard.component';
import {NavbarComponent} from './components/navbar/navbar.component';
import {ArtifactErrorComponent} from './components/artifact-error/artifact-error.component';
import {MaterialModule} from '../../modules/material-module';
import {LegendComponent} from './components/legend/legend.component';
import {FooterComponent} from './components/footer/footer.component';
import {ArtifactHeadingComponent} from './components/artifact-heading/artifact-heading.component';
import {ArtifactDownloadComponent} from './components/artifact-download/artifact-download.component';
import {ArtifactPreviewComponent} from './components/artifact-preview/artifact-preview.component';


@NgModule({
  imports: [
    CedarIconDirective,
    CommonModule,
    TranslatePipe,
    MaterialModule,

  ],
  declarations: [
    SpinnerComponent,
    DashboardComponent,
    ArtifactErrorComponent,
    NavbarComponent,
    FooterComponent,
    LegendComponent,
    ArtifactHeadingComponent,
    ArtifactDownloadComponent,
    ArtifactPreviewComponent,
  ],
  exports: [
    CedarIconDirective,
    CommonModule,
    TranslatePipe,
    SpinnerComponent,
    ArtifactErrorComponent,
    NavbarComponent,
    FooterComponent,
    LegendComponent,
    ArtifactHeadingComponent,
    ArtifactDownloadComponent,
    ArtifactPreviewComponent,
  ]
})
export class SharedModule {
}
