# -*- coding: utf-8 -*-
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
import numpy as np

font_path='/mnt/c/Windows/Fonts/msyh.ttc'
fp=fm.FontProperties(fname=font_path)
plt.rcParams['axes.unicode_minus']=False

BLUE='#2F5597'; LIGHT='#8FAADC'; ORANGE='#C55A11'; GREEN='#548235'; GRAY='#7F7F7F'

def style_ax(ax, ylabel=None):
    for s in ['top','right']:
        ax.spines[s].set_visible(False)
    ax.spines['left'].set_color('#BFBFBF'); ax.spines['bottom'].set_color('#BFBFBF')
    ax.tick_params(colors='#333333', labelsize=11)
    for lb in ax.get_xticklabels()+ax.get_yticklabels():
        lb.set_fontproperties(fp)
    ax.grid(axis='y', linestyle='--', alpha=0.35)
    ax.set_axisbelow(True)

# 1 execution summary chart
fig,ax=plt.subplots(figsize=(8,4.2),dpi=160)
cats=['功能测试用例','接口测试用例','性能测试用例']
vals=[28,14,4]
colors=[BLUE,LIGHT,GREEN]
bars=ax.bar(cats,vals,color=colors,width=0.52,edgecolor='white')
for b,v in zip(bars,vals):
    ax.text(b.get_x()+b.get_width()/2, v+0.6, f'{v} 条（100%通过）', ha='center', va='bottom', fontsize=11, fontproperties=fp, color='#333')
ax.set_ylim(0,34); ax.set_ylabel('用例数量（条）', fontproperties=fp, fontsize=11)
ax.set_title('测试用例执行情况统计', fontproperties=fp, fontsize=14, color='#1F3864', pad=12, fontweight='bold')
style_ax(ax)
plt.tight_layout(); plt.savefig('chart_exec.png',bbox_inches='tight',facecolor='white'); plt.close()

# 2 module distribution
mods=['多源接入与\n质量校验','编码解析\n与解码','统一存储与\n时效管理','检索统计与\n可视化','开放接口与\n订阅推送','编码规则与\n字典配置','用户认证与\n权限管理','系统运维与\n数据备份']
vals=[3,3,3,4,4,3,4,4]
fig,ax=plt.subplots(figsize=(10,4.8),dpi=160)
bars=ax.bar(range(len(mods)),vals,color=BLUE,width=0.58)
for b,v in zip(bars,vals):
    ax.text(b.get_x()+b.get_width()/2, v+0.06, str(v), ha='center', va='bottom', fontsize=11, fontproperties=fp, color='#333')
ax.set_xticks(range(len(mods))); ax.set_xticklabels(mods, fontproperties=fp, fontsize=9.5)
ax.set_ylim(0,5); ax.set_ylabel('功能测试用例数（条）', fontproperties=fp, fontsize=11)
ax.set_title('功能测试用例的模块分布', fontproperties=fp, fontsize=14, color='#1F3864', pad=12, fontweight='bold')
style_ax(ax)
plt.tight_layout(); plt.savefig('chart_module.png',bbox_inches='tight',facecolor='white'); plt.close()

# 3 bug severity
levels=['严重','一般','轻微','建议']; counts=[6,9,4,2]
colors=[ORANGE,'#ED7D31','#F4B183',LIGHT]
fig,ax=plt.subplots(figsize=(8,4.2),dpi=160)
bars=ax.bar(levels,counts,color=colors,width=0.5)
for b,v in zip(bars,counts):
    ax.text(b.get_x()+b.get_width()/2, v+0.15, f'{v} 项', ha='center', va='bottom', fontsize=11, fontproperties=fp, color='#333')
ax.set_ylim(0,11); ax.set_ylabel('缺陷数量（项）', fontproperties=fp, fontsize=11)
ax.set_title('缺陷严重程度分布', fontproperties=fp, fontsize=14, color='#1F3864', pad=12, fontweight='bold')
style_ax(ax)
plt.tight_layout(); plt.savefig('chart_severity.png',bbox_inches='tight',facecolor='white'); plt.close()

# 4 bug module distribution
short=['模块1 接入校验','模块2 编码解码','模块3 存储时效','模块4 检索可视化','模块5 开放接口','模块6 规则字典','模块7 认证权限','模块8 运维备份']
vals=[3,2,2,1,4,2,4,3]
fig,ax=plt.subplots(figsize=(10,4.7),dpi=160)
bars=ax.barh(range(len(short))[::-1],vals,color=LIGHT,height=0.56)
ax.set_yticks(range(len(short))[::-1]); ax.set_yticklabels(short, fontproperties=fp, fontsize=10)
for y,v in zip(range(len(short))[::-1],vals):
    ax.text(v+0.06,y,str(v),va='center',ha='left',fontsize=11,color='#333')
ax.set_xlim(0,5); ax.set_xlabel('缺陷数量（项）', fontproperties=fp, fontsize=11)
ax.set_title('缺陷的模块分布', fontproperties=fp, fontsize=14, color='#1F3864', pad=12, fontweight='bold')
for s in ['top','right']: ax.spines[s].set_visible(False)
ax.spines['left'].set_color('#BFBFBF'); ax.spines['bottom'].set_color('#BFBFBF')
ax.tick_params(colors='#333333', labelsize=11)
ax.grid(axis='x', linestyle='--', alpha=0.35); ax.set_axisbelow(True)
plt.tight_layout(); plt.savefig('chart_bug_module.png',bbox_inches='tight',facecolor='white'); plt.close()
print('charts done')
