/**
 * 应用路由。
 *
 * 需求：项目列表为首页；文件列表、详情、比较按项目维度组织。
 */

import { Routes } from '@angular/router';
import { DiffView } from './components/diff-view/diff-view';
import { FileDetail } from './components/file-detail/file-detail';
import { FileList } from './components/file-list/file-list';
import { GitAnalysis } from './components/git-analysis/git-analysis';
import { ProjectList } from './components/project-list/project-list';
import { ReportList } from './components/report-list/report-list';

/** 路由表。 */
export const routes: Routes = [
  { path: '', component: ProjectList },
  { path: 'projects/:id/files', component: FileList },
  { path: 'projects/:id/files/:fileId', component: FileDetail },
  { path: 'projects/:id/compare/:leftId/:rightId', component: DiffView },
  { path: 'git', component: GitAnalysis },
  { path: 'reports', component: ReportList },
];
