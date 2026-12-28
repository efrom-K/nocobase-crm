"""Only the disposable PostgreSQL fixture from the existing migration CI job."""
import subprocess
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from paperwork_block_update import BLOCKS, codes, update_sql, sql_text

def run(sql, ok=True):
    done=subprocess.run(['psql','-X','-At','-v','ON_ERROR_STOP=1','-d','crm_paperwork_fixture'],input=sql,text=True,capture_output=True)
    if (done.returncode==0)!=ok:
        raise AssertionError(done.stderr[:600])
    return done.stdout

def install(values):
    for uid,code in values.items():
        run("UPDATE \"flowModels\" SET options=jsonb_set(options::jsonb,'{stepParams,jsSettings,runJs,code}',to_jsonb("+sql_text(code)+"),false)::json WHERE uid='"+uid+"';")

def check(values):
    for uid,code in values.items():
        assert run("SELECT options::jsonb#>>'{stepParams,jsSettings,runJs,code}' = "+sql_text(code)+" FROM \"flowModels\" WHERE uid='"+uid+"';").strip()=='t'

if __name__=='__main__':
    current=codes();old={uid:'previous synthetic block '+uid for uid in BLOCKS}
    assert all(len(code)>5000 and '// @include' not in code for code in current.values())
    install(old);check(old)
    sql=update_sql(old,current)
    run(sql);check(current)
    run(sql);check(current)
    drift={**old,'paperjrnblk1':'unexpected edited code'}
    install(drift)
    run(sql,ok=False);check(drift)
    install(current)
    print('Guarded update: both mapped blocks, known prior -> new, repeat, drift rollback')
