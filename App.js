import React, { useEffect, useMemo, useState } from "react";
import { SafeAreaView, ScrollView, View, Text, Pressable, StyleSheet, Alert, Share } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "bh_predictor_native_v1";
const seed = `K>S,K>S,K>S,K>K,K>S,K>S,K>K,K>S,K>K,K>K,K>S,S>S,K>S,K>K,K>S,K>K,S>S,S>K,S>K,S>K,K>K,K>S,K>K,K>K,K>S,K>K,S>K,K>S,K>S,K>S,K>S,K>S,K>K,K>K,S>S,S>S,S>S,S>K,S>S,S>K,K>K,S>K,K>K,K>K,K>S,K>S,K>K,S>S,S>K,K>K,S>K,S>S,K>K,K>S,K>S,K>K,K>K,K>S,K>S,K>K,K>K,S>S,S>K,S>S,K>K,K>S,K>S,K>S,K>S,K>S,S>K,S>S,K>K,S>K,S>K,K>S,K>S,S>K,S>K,S>S,K>K,S>K,S>S,K>K,K>K,K>S,S>K,K>S,K>S,S>S,S>S,S>K,S>S,K>S,S>S,K>K,S>S,S>S,S>K,S>S`.split(",").map(v => ({ bet: v[0], winner: v[2] }));

const pct = (a,b) => b ? Math.round(a / b * 100) : 0;
const count = (arr, key, val) => arr.filter(x => x[key] === val).length;
const predict = (data) => {
  const wins = data.map(x => x.winner), N = wins.length;
  const overall = (count(data, "winner", "K") + 1) / (N + 2);
  const recent = data.slice(-10);
  const recentK = (count(recent, "winner", "K") + 1) / (recent.length + 2);
  let transK = .5, contextK = .5;
  if (N > 1) {
    const prev = wins[N-1];
    const samePrev = data.slice(0,-1).filter((x,i) => wins[i] === prev);
    transK = (count(samePrev, "winner", "K") + 1) / (samePrev.length + 2);
  }
  if (N > 2) {
    const a = wins[N-2], b = wins[N-1], matches = [];
    for (let i=2; i<N; i++) if (wins[i-2] === a && wins[i-1] === b) matches.push(data[i]);
    contextK = (count(matches, "winner", "K") + 1) / (matches.length + 2);
  }
  const k = Math.round((overall*.30 + recentK*.35 + transK*.20 + contextK*.15)*100);
  return { k, s: 100-k, parts: [overall,recentK,transK,contextK] };
};

export default function App() {
  const [data, setData] = useState(seed);
  const [predictions, setPredictions] = useState([]);
  const [pending, setPending] = useState(null);
  const [bet, setBet] = useState("K");
  const [winner, setWinner] = useState("K");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          if (Array.isArray(saved.data)) {
            setData(saved.data); setPredictions(saved.predictions || []); setPending(saved.pending || null);
          }
        }
      } catch {}
      setLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(KEY, JSON.stringify({data,predictions,pending})).catch(()=>{});
  }, [data,predictions,pending,loaded]);

  const m = useMemo(() => predict(data), [data]);
  const resolved = predictions.filter(x => x.actual);
  const hits = resolved.filter(x => x.pred === x.actual).length;
  const nonBet = data.filter(x => x.bet !== x.winner).length;
  const recentResolved = resolved.slice(-20);
  const recentHits = recentResolved.filter(x => x.pred === x.actual).length;
  const addResult = () => {
    if (pending) {
      setPredictions(prev => {
        const next = [...prev]; const i = next.findLastIndex ? next.findLastIndex(x => !x.actual) : [...next].reverse().findIndex(x => !x.actual);
        const idx = next.findLastIndex ? i : (i < 0 ? -1 : next.length - 1 - i);
        if (idx >= 0) next[idx] = {...next[idx], actual: winner};
        return next;
      });
      setPending(null);
    }
    setData(prev => [...prev, {bet,winner,date:new Date().toISOString()}]);
    Alert.alert("記録しました", pending ? "保存済み予想と自動照合しました。" : "集計と次回予想を更新しました。");
  };
  const savePrediction = () => {
    if (pending) return Alert.alert("確認", "未確定の予想があります。先に結果を記録してください。");
    const pred = m.k >= m.s ? "K" : "S";
    const p = {pred, k:m.k, s:m.s, date:new Date().toISOString(), actual:null};
    setPredictions(prev => [...prev,p]); setPending(p);
    Alert.alert("予想を保存", `${pred === "K" ? "KING" : "SHARK"} を保存しました。結果を見る前に保存してね。`);
  };
  const exportData = async () => {
    const lines = ["type,bet,winner,prediction,actual,date"];
    data.forEach(x => lines.push(`result,${x.bet},${x.winner},,,${x.date || ""}`));
    predictions.forEach(x => lines.push(`prediction,,,${x.pred},${x.actual || ""},${x.date || ""}`));
    try { await Share.share({message: lines.join("\n"), title:"BLUFF HOUSE CSVデータ"}); }
    catch { Alert.alert("共有できませんでした"); }
  };
  const reset = () => Alert.alert("全データを削除", "初期100件を含む全記録を削除しますか？", [
    {text:"キャンセル",style:"cancel"},
    {text:"削除",style:"destructive",onPress:()=>{setData([]);setPredictions([]);setPending(null);}}
  ]);
  const k = count(data,"winner","K"), s = data.length-k;
  const betWins = data.filter(x=>x.bet===x.winner).length;
  const recent = data.slice(-10);
  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.container}>
    <View style={styles.header}><View><Text style={styles.brand}>BLUFF HOUSE</Text><Text style={styles.title}>AI PREDICTOR</Text></View><Text style={styles.version}>NATIVE · iOS</Text></View>
    <View style={styles.card}>
      <Text style={styles.section}>次回の参考予想</Text>
      <View style={styles.row}>
        <View style={styles.half}><Text style={styles.label}>KING SCORE</Text><Text style={styles.scoreGold}>{m.k}%</Text><View style={styles.track}><View style={[styles.bar,{width:`${m.k}%`}]}/></View></View>
        <View style={styles.half}><Text style={styles.label}>SHARK SCORE</Text><Text style={styles.score}>{m.s}%</Text><View style={styles.track}><View style={[styles.barBlue,{width:`${m.s}%`}]}/></View></View>
      </View>
      <Text style={styles.labelCenter}>モデルの暫定予想</Text><Text style={styles.pick}>{m.k>=m.s?"KING":"SHARK"}</Text>
      <Text style={styles.hint}>全体 {Math.round(m.parts[0]*100)}% · 直近 {Math.round(m.parts[1]*100)}% · 直前 {Math.round(m.parts[2]*100)}% · 2連続 {Math.round(m.parts[3]*100)}%</Text>
      <Button title="この予想を保存する" onPress={savePrediction} primary/>
      <Text style={styles.hint}>{pending ? `未確定：${pending.pred==="K"?"KING":"SHARK"}（結果入力で照合）` : "予想未保存"}</Text>
    </View>
    <View style={styles.metrics}>
      <Metric label="総記録数" value={`${data.length}`} />
      <Metric label="予想的中率" value={resolved.length?`${pct(hits,resolved.length)}%`:"--"} sub={`${hits}/${resolved.length}件`} />
      <Metric label="賭けなかった側の勝率" value={`${pct(nonBet,data.length)}%`} sub={`${nonBet}/${data.length}件`} />
      <Metric label="直近20件 的中率" value={recentResolved.length?`${pct(recentHits,recentResolved.length)}%`:"--"} sub={`${recentHits}/${recentResolved.length}件`} />
    </View>
    <View style={styles.card}>
      <Text style={styles.section}>ゲーム結果を記録</Text><Text style={styles.hintLeft}>予想を保存してから結果を入力すると自動照合します。</Text>
      <Text style={styles.label}>自分が賭けた側</Text><View style={styles.row}><Choice label="KING" active={bet==="K"} onPress={()=>setBet("K")}/><Choice label="SHARK" active={bet==="S"} onPress={()=>setBet("S")}/></View>
      <Text style={styles.label}>実際の勝者</Text><View style={styles.row}><Choice label="KING" active={winner==="K"} onPress={()=>setWinner("K")}/><Choice label="SHARK" active={winner==="S"} onPress={()=>setWinner("S")}/></View>
      <Button title="記録して再分析" onPress={addResult} primary/>
    </View>
    <View style={styles.card}><Text style={styles.section}>集計データ</Text><View style={styles.metrics}><Metric label="KING勝利" value={`${k} (${pct(k,data.length)}%)`}/><Metric label="SHARK勝利" value={`${s} (${pct(s,data.length)}%)`}/><Metric label="賭けた側勝利" value={`${betWins} (${pct(betWins,data.length)}%)`}/><Metric label="賭けなかった側勝利" value={`${nonBet} (${pct(nonBet,data.length)}%)`}/></View><Text style={styles.label}>直近10件</Text><View style={styles.row}>{recent.map((x,i)=><Text key={i} style={[styles.road,{color:x.winner==="K"?"#d8b86f":"#9fc4df"}]}>{x.winner}</Text>)}</View></View>
    <View style={styles.card}><Text style={styles.section}>予想履歴</Text>{predictions.slice(-12).reverse().map((x,i)=><View key={i} style={styles.history}><Text style={styles.hintLeft}>{x.pred==="K"?"KING":"SHARK"} 予想</Text><Text style={styles.hintLeft}>{x.actual?(x.pred===x.actual?"的中":"ハズレ"):`結果待ち`}</Text></View>)}</View>
    <View style={styles.card}><Text style={styles.section}>データ管理</Text><Button title="データを共有・バックアップ" onPress={exportData}/><Button title="全データをリセット" onPress={reset}/></View>
    <Text style={styles.disclaimer}>初期データは前回の100件です。重複の可能性がある追加40件は二重計上していません。スコアは過去データを使った参考値で、勝率や未来の結果を保証する確率ではありません。ゲームが独立抽選なら、過去の並びから次回を予測できるとは限りません。</Text>
  </ScrollView></SafeAreaView>;
}
function Button({title,onPress,primary}){return <Pressable onPress={onPress} style={[styles.button,primary&&styles.primary]}><Text style={[styles.buttonText,primary&&styles.primaryText]}>{title}</Text></Pressable>}
function Choice({label,active,onPress}){return <Pressable onPress={onPress} style={[styles.choice,active&&styles.choiceActive]}><Text style={[styles.buttonText,active&&styles.goldText]}>{label}</Text></Pressable>}
function Metric({label,value,sub}){return <View style={styles.metric}><Text style={styles.label}>{label}</Text><Text style={styles.metricValue}>{value}</Text>{sub?<Text style={styles.hint}>{sub}</Text>:null}</View>}
const styles=StyleSheet.create({
 safe:{flex:1,backgroundColor:"#090909"},container:{padding:15,paddingBottom:35,maxWidth:650,width:"100%",alignSelf:"center"},
 header:{paddingVertical:14,borderBottomWidth:1,borderBottomColor:"#333",flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginBottom:3},
 brand:{color:"#c9a45e",fontSize:11,fontWeight:"900",letterSpacing:4},title:{color:"#fff",fontSize:22,fontWeight:"900",letterSpacing:1},version:{color:"#aaa",fontSize:10,borderWidth:1,borderColor:"#555",padding:6,borderRadius:20},
 card:{backgroundColor:"#151515",borderWidth:1,borderColor:"#333",borderRadius:14,padding:14,marginTop:12},
 section:{color:"#fff",fontSize:16,fontWeight:"800",marginBottom:12},row:{flexDirection:"row",gap:9,justifyContent:"space-between",alignItems:"center"},half:{flex:1},label:{color:"#999",fontSize:11,marginTop:7},scoreGold:{fontSize:31,fontWeight:"900",color:"#d5b36d"},score:{fontSize:31,fontWeight:"900",color:"#fff"},
 track:{height:7,backgroundColor:"#333",borderRadius:9,overflow:"hidden",marginTop:6},bar:{height:7,backgroundColor:"#c9a45e"},barBlue:{height:7,backgroundColor:"#7899b4"},
 labelCenter:{color:"#999",textAlign:"center",fontSize:11,marginTop:14},pick:{color:"#d5b36d",fontSize:31,fontWeight:"900",textAlign:"center",marginTop:2},hint:{color:"#999",fontSize:10,textAlign:"center",marginTop:7},hintLeft:{color:"#999",fontSize:11,marginTop:6},
 button:{backgroundColor:"#242424",borderWidth:1,borderColor:"#555",borderRadius:10,padding:13,alignItems:"center",marginTop:10},primary:{backgroundColor:"#c9a45e",borderColor:"#c9a45e"},buttonText:{color:"#fff",fontSize:13,fontWeight:"800"},primaryText:{color:"#111"},
 metrics:{flexDirection:"row",flexWrap:"wrap",gap:8,marginTop:10},metric:{width:"48%",flexGrow:1,backgroundColor:"#101010",borderWidth:1,borderColor:"#292929",borderRadius:10,padding:10},metricValue:{color:"#fff",fontSize:19,fontWeight:"800",marginTop:5},
 choice:{flex:1,backgroundColor:"#242424",borderWidth:1,borderColor:"#555",borderRadius:9,padding:12,alignItems:"center",marginTop:7},choiceActive:{borderColor:"#c9a45e",backgroundColor:"#332b1d"},goldText:{color:"#e2c47e"},
 road:{fontSize:13,borderWidth:1,borderColor:"#444",borderRadius:7,padding:7,marginTop:8},history:{flexDirection:"row",justifyContent:"space-between",borderBottomWidth:1,borderBottomColor:"#333",paddingVertical:9},disclaimer:{color:"#888",fontSize:10,lineHeight:16,marginTop:15}
});
